import {
  normalizeCategorySlug,
  createEvolutionGroup,
  fetchEvolutionGroups,
  fetchEvolutionParticipants,
  fetchEvolutionInviteCode,
  getWhatsappAdminContext,
  importParticipantsWithDelay,
  json,
  leaveEvolutionGroup,
  logWhatsappAction,
  replaceWhatsappParticipants,
  sendEvolutionText,
  updateEvolutionGroup,
  updateEvolutionGroupPicture,
  updateEvolutionParticipants,
  updateWhatsappGroupRecord,
  upsertWhatsappGroups,
} from './_whatsapp-admin.js';
import { buildDispatchQueueItems, enqueueDispatchQueueItems, runDispatchQueue } from './_dispatch-queue.js';

const DEFAULT_BOOTSTRAP_NUMBER = '5582996932611';

function parseTags(value) {
  if (Array.isArray(value)) {
    return value.map((entry) => String(entry || '').trim()).filter(Boolean);
  }

  return String(value || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function normalizeEditorPayload(body) {
  return {
    subject: String(body.subject || '').trim(),
    public_title: String(body.public_title || body.subject || '').trim(),
    public_description: String(body.public_description || body.description || '').trim(),
    description: String(body.description || '').trim(),
    invite_link: String(body.invite_link || '').trim() || null,
    telegram_chat_id: String(body.telegram_chat_id || '').trim() || null,
    logo_url: String(body.logo_url || '').trim() || null,
    cover_url: String(body.cover_url || '').trim() || null,
    category_slug: String(body.category_slug || '').trim() || null,
    group_type: String(body.group_type || 'general').trim() || 'general',
    display_order: Number(body.display_order || 100),
    capacity_limit: body.capacity_limit ? Number(body.capacity_limit) : null,
    capacity_current: body.capacity_current ? Number(body.capacity_current) : null,
    whatsapp_delay_minutes: Number(body.whatsapp_delay_minutes || 10),
    telegram_delay_minutes: Number(body.telegram_delay_minutes || 10),
    is_public: Boolean(body.is_public),
    is_active: body.is_active !== false,
    is_archived: Boolean(body.is_archived),
    is_default: Boolean(body.is_default),
    send_offers: body.send_offers !== false,
    send_coupons: Boolean(body.send_coupons),
    send_manual: body.send_manual !== false,
    allow_auto_post: body.allow_auto_post !== false,
    allow_telegram_post: Boolean(body.allow_telegram_post),
    tags: parseTags(body.tags),
    notes: String(body.notes || '').trim(),
  };
}

function collectBootstrapParticipants(input, env) {
  const configured = String(env.WHATSAPP_GROUP_BOOTSTRAP_NUMBER || DEFAULT_BOOTSTRAP_NUMBER).trim();
  const baseList = Array.isArray(input) ? input : [];
  return Array.from(new Set([...baseList, configured].filter(Boolean)));
}

function clampBackfillLimit(value, fallback = 20) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(1, Math.min(100, Math.round(numeric)));
}

async function buildGroupBackfillQueueItems({ env, supabase, group, limit }) {
  const normalizedGroupCategory = normalizeCategorySlug(group.category_slug);
  const candidatePoolSize = Math.max(limit * 12, 120);
  const { data: recentProducts, error: productsError } = await supabase
    .from('products')
    .select('id,slug,name,price,old_price,coupon_code,image_url,category,created_at')
    .order('created_at', { ascending: false })
    .limit(candidatePoolSize);

  if (productsError) throw productsError;

  const matchingProducts = (recentProducts || []).filter((product) => {
    if (group.group_type === 'general' || normalizedGroupCategory === 'geral' || !normalizedGroupCategory) {
      return true;
    }
    return normalizeCategorySlug(product.category) === normalizedGroupCategory;
  }).slice(0, limit);

  if (!matchingProducts.length) {
    return { queueItems: [], matchingProducts: [] };
  }

  const baseUrl = String(env.APP_URL || env.PUBLIC_SITE_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');
  const queueItems = matchingProducts.flatMap((product) =>
    buildDispatchQueueItems({
      product,
      baseUrl,
      categorySlug: product.category,
      aiCaption: null,
      whatsappTargets: [{
        group_jid: group.group_jid,
        subject: group.subject,
        whatsapp_delay_minutes: group.whatsapp_delay_minutes || 10,
      }],
      telegramTargets: group.allow_telegram_post && group.telegram_chat_id
        ? [{
            group_jid: group.group_jid,
            telegram_chat_id: group.telegram_chat_id,
            allow_telegram_post: true,
            telegram_delay_minutes: group.telegram_delay_minutes || 10,
          }]
        : [],
      fallbackWhatsappGroupId: null,
      fallbackTelegramChatId: null,
    }),
  );

  return { queueItems, matchingProducts };
}

async function tryPromoteBootstrapAdmin(env, groupJid) {
  const configured = String(env.WHATSAPP_GROUP_BOOTSTRAP_NUMBER || DEFAULT_BOOTSTRAP_NUMBER).trim();
  if (!configured) return;

  try {
    await updateEvolutionParticipants(env, groupJid, [configured], 'promote');
  } catch (error) {
    console.warn('Failed to promote bootstrap admin:', groupJid, error?.message || error);
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const { user, supabase } = await getWhatsappAdminContext(request, env);
    const body = await request.json().catch(() => ({}));
    const action = String(body.action || '');

    if (action === 'sync_groups') {
      const groups = await fetchEvolutionGroups(env);
      const saved = await upsertWhatsappGroups(env, groups);

      await logWhatsappAction(env, {
        action_type: 'sync_groups',
        initiated_by: user.id,
        summary: `${saved.length} grupos sincronizados`,
        payload: { groups: saved.map((group) => group.group_jid) },
      });

      return json({ ok: true, groups: saved });
    }

    if (action === 'refresh_participants') {
      const groupJid = String(body.group_jid || '');
      if (!groupJid) throw new Error('group_jid é obrigatório.');

      const participants = await fetchEvolutionParticipants(env, groupJid);
      await replaceWhatsappParticipants(env, groupJid, participants);

      await logWhatsappAction(env, {
        group_jid: groupJid,
        action_type: 'refresh_participants',
        initiated_by: user.id,
        summary: `${participants.length} participantes sincronizados`,
        payload: { count: participants.length },
      });

      return json({ ok: true, participants_count: participants.length });
    }

    if (action === 'create_group') {
      const editor = normalizeEditorPayload(body);
      const participants = collectBootstrapParticipants(body.participants, env);

      if (!editor.subject) throw new Error('Informe o nome do grupo.');

      const remoteGroup = await createEvolutionGroup(env, {
        subject: editor.subject,
        description: editor.description,
        participants,
      });

      const [savedGroup] = await upsertWhatsappGroups(env, [remoteGroup]);
      await updateWhatsappGroupRecord(env, remoteGroup.group_jid, editor);
      await tryPromoteBootstrapAdmin(env, remoteGroup.group_jid);

      if (participants.length) {
        const participantList = await fetchEvolutionParticipants(env, remoteGroup.group_jid).catch(() => []);
        await replaceWhatsappParticipants(env, remoteGroup.group_jid, participantList, 'create_group');
      }

      await logWhatsappAction(env, {
        group_jid: remoteGroup.group_jid,
        action_type: 'create_group',
        initiated_by: user.id,
        summary: `Grupo ${editor.subject} criado`,
        payload: { participants_count: participants.length },
      });

      return json({ ok: true, group: savedGroup || remoteGroup });
    }

    if (action === 'create_preset_groups') {
      const { data: presets, error: presetsError } = await supabase
        .from('whatsapp_groups')
        .select('*')
        .ilike('group_jid', 'preset-%')
        .order('display_order', { ascending: true });

      if (presetsError) throw presetsError;
      if (!presets?.length) throw new Error('Nenhum preset encontrado para criacao em lote.');

      const created = [];

      for (const preset of presets) {
        const subject = String(preset.subject || '').trim();
        if (!subject) {
          created.push({ subject: '', skipped: true, reason: 'missing_subject' });
          continue;
        }

        try {
          const { data: existing } = await supabase
            .from('whatsapp_groups')
            .select('group_jid, subject')
            .eq('subject', subject)
            .not('group_jid', 'ilike', 'preset-%')
            .limit(1);

          if (existing?.length) {
            created.push({ subject, skipped: true, reason: 'already_exists', group_jid: existing[0].group_jid });
            continue;
          }

          const remoteGroup = await createEvolutionGroup(env, {
            subject,
            description: preset.description || preset.public_description || '',
            participants: collectBootstrapParticipants([], env),
          });

          await upsertWhatsappGroups(env, [remoteGroup]);
          await tryPromoteBootstrapAdmin(env, remoteGroup.group_jid);

          const inviteCode = await fetchEvolutionInviteCode(env, remoteGroup.group_jid).catch(() => '');
          const inviteLink = inviteCode ? `https://chat.whatsapp.com/${inviteCode}` : null;

          await updateWhatsappGroupRecord(env, remoteGroup.group_jid, {
            ...preset,
            invite_link: inviteLink,
            is_archived: false,
          });

          const pictureSource = preset.logo_url || `${String(env.PUBLIC_SITE_URL || env.APP_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '')}/logo.png`;
          await updateEvolutionGroupPicture(env, remoteGroup.group_jid, pictureSource).catch((error) => {
            console.warn('Failed to update group picture:', remoteGroup.group_jid, error?.message || error);
          });

          created.push({ subject, skipped: false, group_jid: remoteGroup.group_jid, invite_link: inviteLink });
        } catch (presetError) {
          created.push({
            subject,
            skipped: true,
            reason: 'failed',
            error: presetError?.message || 'Falha ao criar grupo',
          });
        }
      }

      await logWhatsappAction(env, {
        action_type: 'create_preset_groups',
        initiated_by: user.id,
        summary: `${created.filter((item) => !item.skipped).length} grupos tematicos criados`,
        payload: { created },
      });

      return json({ ok: true, created });
    }

    if (action === 'save_group') {
      const groupJid = String(body.group_jid || '');
      if (!groupJid) throw new Error('group_jid é obrigatório.');

      const editor = normalizeEditorPayload(body);
      const { data: currentGroup, error: currentGroupError } = await supabase
        .from('whatsapp_groups')
        .select('group_jid, subject, description')
        .eq('group_jid', groupJid)
        .single();

      if (currentGroupError) throw currentGroupError;

      const subjectChanged = String(currentGroup?.subject || '').trim() !== String(editor.subject || '').trim();
      const descriptionChanged = String(currentGroup?.description || '').trim() !== String(editor.description || '').trim();

      if (subjectChanged || descriptionChanged) {
        await updateEvolutionGroup(env, groupJid, {
          subject: subjectChanged ? editor.subject : undefined,
          description: descriptionChanged ? editor.description : undefined,
        });
      }

      const updated = await updateWhatsappGroupRecord(env, groupJid, editor);

      await logWhatsappAction(env, {
        group_jid: groupJid,
        action_type: 'save_group',
        initiated_by: user.id,
        summary: `Grupo ${editor.subject || groupJid} atualizado`,
      });

      return json({ ok: true, group: updated });
    }

    if (action === 'refresh_invite_link') {
      const groupJid = String(body.group_jid || '');
      if (!groupJid) throw new Error('group_jid é obrigatório.');

      const inviteCode = await fetchEvolutionInviteCode(env, groupJid);
      const inviteLink = inviteCode ? `https://chat.whatsapp.com/${inviteCode}` : null;
      const updated = await updateWhatsappGroupRecord(env, groupJid, { invite_link: inviteLink });

      await logWhatsappAction(env, {
        group_jid: groupJid,
        action_type: 'refresh_invite_link',
        initiated_by: user.id,
        summary: 'Link publico atualizado',
        payload: { invite_link: inviteLink },
      });

      return json({ ok: true, group: updated });
    }

    if (action === 'apply_group_picture') {
      const groupJid = String(body.group_jid || '');
      const imageUrl = String(body.image_url || body.logo_url || '').trim();
      if (!groupJid || !imageUrl) throw new Error('group_jid e image_url são obrigatórios.');

      await updateEvolutionGroupPicture(env, groupJid, imageUrl);

      await logWhatsappAction(env, {
        group_jid: groupJid,
        action_type: 'apply_group_picture',
        initiated_by: user.id,
        summary: 'Foto do grupo atualizada',
        payload: { image_url: imageUrl },
      });

      return json({ ok: true });
    }

    if (action === 'set_default') {
      const groupJid = String(body.group_jid || '');
      if (!groupJid) throw new Error('group_jid é obrigatório.');

      await supabase.from('whatsapp_groups').update({ is_default: false }).neq('group_jid', groupJid);
      const { data, error } = await supabase
        .from('whatsapp_groups')
        .update({ is_default: true })
        .eq('group_jid', groupJid)
        .select('*')
        .single();

      if (error) throw error;

      await logWhatsappAction(env, {
        group_jid: groupJid,
        action_type: 'set_default',
        initiated_by: user.id,
        summary: 'Grupo marcado como padrão',
      });

      return json({ ok: true, group: data });
    }

    if (action === 'archive_group') {
      const groupJid = String(body.group_jid || '');
      if (!groupJid) throw new Error('group_jid é obrigatório.');

      const { data, error } = await supabase
        .from('whatsapp_groups')
        .update({ is_archived: true, is_active: false, is_public: false })
        .eq('group_jid', groupJid)
        .select('*')
        .single();

      if (error) throw error;

      await logWhatsappAction(env, {
        group_jid: groupJid,
        action_type: 'archive_group',
        initiated_by: user.id,
        summary: 'Grupo arquivado no painel',
      });

      return json({ ok: true, group: data });
    }

    if (action === 'delete_group_local') {
      const groupJid = String(body.group_jid || '');
      if (!groupJid) throw new Error('group_jid é obrigatório.');

      const { error } = await supabase
        .from('whatsapp_groups')
        .delete()
        .eq('group_jid', groupJid);

      if (error) throw error;

      await logWhatsappAction(env, {
        group_jid: groupJid,
        action_type: 'delete_group_local',
        initiated_by: user.id,
        summary: 'Grupo removido do painel',
      });

      return json({ ok: true });
    }

    if (action === 'leave_group') {
      const groupJid = String(body.group_jid || '');
      if (!groupJid) throw new Error('group_jid é obrigatório.');

      await leaveEvolutionGroup(env, groupJid);

      const { data, error } = await supabase
        .from('whatsapp_groups')
        .update({ is_active: false, is_archived: true })
        .eq('group_jid', groupJid)
        .select('*')
        .single();

      if (error) throw error;

      await logWhatsappAction(env, {
        group_jid: groupJid,
        action_type: 'leave_group',
        initiated_by: user.id,
        summary: 'Instancia saiu do grupo',
      });

      return json({ ok: true, group: data });
    }

    if (action === 'send_test') {
      const groupJid = String(body.group_jid || '');
      const text = String(body.text || '').trim() || 'Teste manual enviado pelo painel RedeBrasil Ofertas.';
      if (!groupJid) throw new Error('group_jid é obrigatório.');

      const response = await sendEvolutionText(env, groupJid, text);

      await logWhatsappAction(env, {
        group_jid: groupJid,
        action_type: 'send_test',
        initiated_by: user.id,
        summary: 'Mensagem teste enviada',
        payload: { text },
      });

      return json({ ok: true, response });
    }

    if (action === 'enqueue_group_backfill') {
      const groupJid = String(body.group_jid || '');
      const backfillLimit = clampBackfillLimit(body.limit, 20);
      const processNow = body.process_now !== false;
      if (!groupJid) throw new Error('group_jid é obrigatório.');

      const { data: group, error: groupError } = await supabase
        .from('whatsapp_groups')
        .select('*')
        .eq('group_jid', groupJid)
        .single();

      if (groupError) throw groupError;
      if (!group) throw new Error('Grupo não encontrado.');
      if (!group.is_active || group.is_archived) {
        throw new Error('Esse grupo não está ativo para receber publicações.');
      }

      const { queueItems, matchingProducts } = await buildGroupBackfillQueueItems({
        env,
        supabase,
        group,
        limit: backfillLimit,
      });

      if (!matchingProducts.length) {
        return json({
          ok: true,
          queued_count: 0,
          processed_now: false,
          message: 'Nenhum produto elegível encontrado para esse grupo.',
        });
      }

      const queued = await enqueueDispatchQueueItems(env, queueItems);
      const dispatchSummary = processNow && queued.length
        ? await runDispatchQueue(env, { limit: Math.min(60, queued.length) })
        : null;

      await logWhatsappAction(env, {
        group_jid: group.group_jid,
        action_type: 'enqueue_group_backfill',
        initiated_by: user.id,
        summary: `${queued.length} itens do estoque enfileirados para ${group.subject}`,
        payload: {
          requested_limit: backfillLimit,
          matched_products: matchingProducts.length,
          queued_count: queued.length,
          process_now: processNow,
        },
      });

      return json({
        ok: true,
        queued_count: queued.length,
        matched_products: matchingProducts.length,
        processed_now: Boolean(dispatchSummary),
        dispatch: dispatchSummary,
      });
    }

    if (action === 'enqueue_all_segments_backfill') {
      const perGroupLimit = clampBackfillLimit(body.limit, 10);
      const processNow = body.process_now !== false;
      const maxGroups = clampBackfillLimit(body.max_groups, 20);

      const { data: groups, error: groupsError } = await supabase
        .from('whatsapp_groups')
        .select('*')
        .eq('is_active', true)
        .eq('is_archived', false)
        .eq('send_offers', true)
        .eq('allow_auto_post', true)
        .neq('group_type', 'general')
        .order('display_order', { ascending: true })
        .limit(maxGroups);

      if (groupsError) throw groupsError;

      const targets = (groups || []).filter((group) => {
        const category = normalizeCategorySlug(group.category_slug);
        return category && category !== 'geral' && category !== 'general';
      });

      if (!targets.length) {
        return json({ ok: true, queued_count: 0, groups: [], message: 'Nenhum grupo segmentado ativo encontrado.' });
      }

      const queuedByGroup = [];
      const allQueueItems = [];

      for (const group of targets) {
        const { queueItems, matchingProducts } = await buildGroupBackfillQueueItems({
          env,
          supabase,
          group,
          limit: perGroupLimit,
        });

        if (!matchingProducts.length) {
          queuedByGroup.push({
            group_jid: group.group_jid,
            subject: group.subject,
            matched_products: 0,
            queued_count: 0,
          });
          continue;
        }

        allQueueItems.push(...queueItems);
        queuedByGroup.push({
          group_jid: group.group_jid,
          subject: group.subject,
          matched_products: matchingProducts.length,
          queued_count: queueItems.length,
        });
      }

      const queued = allQueueItems.length ? await enqueueDispatchQueueItems(env, allQueueItems) : [];
      const dispatchSummary = processNow && queued.length
        ? await runDispatchQueue(env, { limit: Math.min(120, queued.length) })
        : null;

      await logWhatsappAction(env, {
        action_type: 'enqueue_all_segments_backfill',
        initiated_by: user.id,
        summary: `${queued.length} itens enfileirados para grupos segmentados`,
        payload: {
          per_group_limit: perGroupLimit,
          groups_scanned: targets.length,
          queued_count: queued.length,
          process_now: processNow,
          groups: queuedByGroup,
        },
      });

      return json({
        ok: true,
        queued_count: queued.length,
        groups: queuedByGroup,
        processed_now: Boolean(dispatchSummary),
        dispatch: dispatchSummary,
      });
    }

    if (action === 'process_dispatch_queue') {
      const limit = clampBackfillLimit(body.limit, 40);
      const summary = await runDispatchQueue(env, { limit });

      await logWhatsappAction(env, {
        action_type: 'process_dispatch_queue',
        initiated_by: user.id,
        summary: `Fila processada manualmente (${summary.sent} enviados)`,
        payload: summary,
      });

      return json({ ok: true, summary });
    }

    if (action === 'import_participants') {
      const groupJid = String(body.group_jid || '');
      const rawNumbers = String(body.numbers || '');
      const delayMs = body.delay_ms;
      if (!groupJid) throw new Error('group_jid é obrigatório.');
      if (!rawNumbers.trim()) throw new Error('Cole ao menos um número para importar.');

      const numbers = rawNumbers
        .split(/\r?\n|,|;|\s+/)
        .map((entry) => entry.trim())
        .filter(Boolean);

      const result = await importParticipantsWithDelay(env, {
        groupJid,
        initiatedBy: user.id,
        numbers,
        delayMs,
      });

      const participantList = await fetchEvolutionParticipants(env, groupJid).catch(() => []);
      if (participantList.length) {
        await replaceWhatsappParticipants(env, groupJid, participantList, 'import');
      }

      return json({ ok: true, ...result });
    }

    if (action === 'remove_participant') {
      const groupJid = String(body.group_jid || '');
      const participantJid = String(body.participant_jid || '');
      if (!groupJid || !participantJid) {
        throw new Error('group_jid e participant_jid são obrigatórios.');
      }

      await updateEvolutionParticipants(env, groupJid, [participantJid], 'remove');

      const { error } = await supabase
        .from('whatsapp_group_participants')
        .delete()
        .eq('group_jid', groupJid)
        .eq('participant_jid', participantJid);

      if (error) throw error;

      await logWhatsappAction(env, {
        group_jid: groupJid,
        action_type: 'remove_participant',
        initiated_by: user.id,
        summary: `${participantJid} removido do grupo`,
      });

      return json({ ok: true });
    }

    throw new Error('Ação não suportada.');
  } catch (error) {
    console.error('admin-whatsapp-groups-action POST error:', error);
    return json({ error: error.message || 'Falha ao executar ação.' }, 500);
  }
}
