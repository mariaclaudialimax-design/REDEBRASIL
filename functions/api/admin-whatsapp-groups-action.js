import {
  createEvolutionGroup,
  fetchEvolutionGroups,
  fetchEvolutionParticipants,
  getWhatsappAdminContext,
  importParticipantsWithDelay,
  json,
  logWhatsappAction,
  replaceWhatsappParticipants,
  sendEvolutionText,
  updateEvolutionGroup,
  updateEvolutionParticipants,
  updateWhatsappGroupRecord,
  upsertWhatsappGroups,
} from './_whatsapp-admin.js';

function parseTags(value) {
  if (Array.isArray(value)) {
    return value.map((entry) => String(entry || '').trim()).filter(Boolean);
  }

  return String(value || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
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
      if (!groupJid) throw new Error('group_jid Ã© obrigatÃ³rio.');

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
      const subject = String(body.subject || '').trim();
      const description = String(body.description || '').trim();
      const participants = Array.isArray(body.participants) ? body.participants : [];
      const tags = parseTags(body.tags);
      const notes = String(body.notes || '').trim();

      if (!subject) throw new Error('Informe o nome do grupo.');

      const remoteGroup = await createEvolutionGroup(env, { subject, description, participants });
      const [savedGroup] = await upsertWhatsappGroups(env, [remoteGroup]);

      await updateWhatsappGroupRecord(env, remoteGroup.group_jid, {
        subject,
        description,
        is_active: body.is_active !== false,
        is_default: Boolean(body.is_default),
        send_offers: body.send_offers !== false,
        send_coupons: Boolean(body.send_coupons),
        send_manual: body.send_manual !== false,
        tags,
        notes,
      });

      if (participants.length) {
        const participantList = await fetchEvolutionParticipants(env, remoteGroup.group_jid).catch(() => []);
        await replaceWhatsappParticipants(env, remoteGroup.group_jid, participantList, 'create_group');
      }

      await logWhatsappAction(env, {
        group_jid: remoteGroup.group_jid,
        action_type: 'create_group',
        initiated_by: user.id,
        summary: `Grupo ${subject} criado`,
        payload: { participants_count: participants.length },
      });

      return json({ ok: true, group: savedGroup || remoteGroup });
    }

    if (action === 'save_group') {
      const groupJid = String(body.group_jid || '');
      if (!groupJid) throw new Error('group_jid Ã© obrigatÃ³rio.');

      const subject = String(body.subject || '').trim();
      const description = String(body.description || '').trim();
      const tags = parseTags(body.tags);
      const notes = String(body.notes || '').trim();

      await updateEvolutionGroup(env, groupJid, { subject, description });

      const updated = await updateWhatsappGroupRecord(env, groupJid, {
        subject,
        description,
        is_active: body.is_active !== false,
        is_default: Boolean(body.is_default),
        send_offers: body.send_offers !== false,
        send_coupons: Boolean(body.send_coupons),
        send_manual: body.send_manual !== false,
        tags,
        notes,
      });

      await logWhatsappAction(env, {
        group_jid: groupJid,
        action_type: 'save_group',
        initiated_by: user.id,
        summary: `Grupo ${subject || groupJid} atualizado`,
      });

      return json({ ok: true, group: updated });
    }

    if (action === 'set_default') {
      const groupJid = String(body.group_jid || '');
      if (!groupJid) throw new Error('group_jid Ã© obrigatÃ³rio.');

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
        summary: 'Grupo marcado como padrÃ£o',
      });

      return json({ ok: true, group: data });
    }

    if (action === 'send_test') {
      const groupJid = String(body.group_jid || '');
      const text = String(body.text || '').trim() || 'Teste manual enviado pelo painel RedeBrasil Ofertas.';
      if (!groupJid) throw new Error('group_jid Ã© obrigatÃ³rio.');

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

    if (action === 'import_participants') {
      const groupJid = String(body.group_jid || '');
      const rawNumbers = String(body.numbers || '');
      const delayMs = body.delay_ms;
      if (!groupJid) throw new Error('group_jid Ã© obrigatÃ³rio.');
      if (!rawNumbers.trim()) throw new Error('Cole ao menos um nÃºmero para importar.');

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
        throw new Error('group_jid e participant_jid sÃ£o obrigatÃ³rios.');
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

    throw new Error('AÃ§Ã£o nÃ£o suportada.');
  } catch (error) {
    console.error('admin-whatsapp-groups-action POST error:', error);
    return json({ error: error.message || 'Falha ao executar aÃ§Ã£o.' }, 500);
  }
}
