
import { normalizeCategorySlug, createEvolutionGroup, fetchEvolutionGroups, fetchEvolutionParticipants, fetchEvolutionInviteCode, getWhatsappAdminContext, importParticipantsWithDelay, json, leaveEvolutionGroup, logWhatsappAction, replaceWhatsappParticipants, sendEvolutionText, updateEvolutionGroup, updateEvolutionGroupPicture, updateEvolutionParticipants, updateWhatsappGroupRecord, upsertWhatsappGroups } from './_whatsapp-admin.js';
import { buildDispatchQueueItems, enqueueDispatchQueueItems } from './_dispatch-queue.js';
import { runWhatsappGeneralPoolMaintenance } from './_whatsapp-general-pool.js';

const DEFAULT_BOOTSTRAP_NUMBER = '5582996932611';

function parseTags(value) {
    if (Array.isArray(value)) return value.map(v => String(v || '').trim()).filter(Boolean);
    return String(value || '').split(',').map(v => v.trim()).filter(Boolean);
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
        is_public: Boolean(body.is_public) ? 1 : 0,
        is_active: body.is_active !== false ? 1 : 0,
        is_archived: Boolean(body.is_archived) ? 1 : 0,
        is_default: Boolean(body.is_default) ? 1 : 0,
        send_offers: body.send_offers !== false ? 1 : 0,
        send_coupons: Boolean(body.send_coupons) ? 1 : 0,
        send_manual: body.send_manual !== false ? 1 : 0,
        allow_auto_post: body.allow_auto_post !== false ? 1 : 0,
        allow_telegram_post: Boolean(body.allow_telegram_post) ? 1 : 0,
        tags: JSON.stringify(parseTags(body.tags)),
        notes: String(body.notes || '').trim(),
    };
}

function parsePayloadSafe(value) {
    if (!value) return {};
    if (typeof value === 'object') return value;
    try { return JSON.parse(value); } catch { return {}; }
}

async function buildGroupBackfillQueueItems({ env, db, group, limit }) {
    const normCat = normalizeCategorySlug(group.category_slug);
    const poolSize = Math.max(limit * 12, 120);
    const { results: products } = await db.prepare("SELECT * FROM products WHERE is_archived = 0 ORDER BY created_at DESC LIMIT ?").bind(poolSize).all();
    
    const matching = (products || []).filter(p => {
        if (group.group_type === 'general' || normCat === 'geral' || !normCat) return true;
        return normalizeCategorySlug(p.category) === normCat;
    }).slice(0, limit);

    if (!matching.length) return { queueItems: [] };

    const baseUrl = String(env.APP_URL || env.PUBLIC_SITE_URL || 'https://redebrasilofertas.com.br').replace(/\/$/, '');
    const items = matching.flatMap(p => buildDispatchQueueItems({
        product: p, baseUrl, categorySlug: p.category, aiCaption: null,
        whatsappTargets: [{ group_jid: group.group_jid, subject: group.subject, whatsapp_delay_minutes: group.whatsapp_delay_minutes || 10 }],
        telegramTargets: (group.allow_telegram_post && group.telegram_chat_id) ? [{ group_jid: group.group_jid, telegram_chat_id: group.telegram_chat_id, allow_telegram_post: true, telegram_delay_minutes: group.telegram_delay_minutes || 10 }] : []
    }));
    return { queueItems: items, matchingProducts: matching };
}

export async function onRequestPost(context) {
    const { request, env } = context;
    try {
        const { user, db } = await getWhatsappAdminContext(request, env);
        const body = await request.json().catch(() => ({}));
        const action = String(body.action || '');

        if (action === 'sync_groups') {
            const groups = await fetchEvolutionGroups(env);
            const saved = await upsertWhatsappGroups(env, groups);
            await logWhatsappAction(env, { action_type: 'sync_groups', initiated_by: user.id, summary: `${saved.length} grupos sincronizados` });
            return json({ ok: true, groups: saved });
        }

        if (action === 'create_group') {
            const editor = normalizeEditorPayload(body);
            if (!editor.subject) throw new Error('Nome do grupo obrigatório.');
            const participants = Array.from(new Set([...(Array.isArray(body.participants) ? body.participants : []), String(env.WHATSAPP_GROUP_BOOTSTRAP_NUMBER || DEFAULT_BOOTSTRAP_NUMBER)].filter(Boolean)));
            const remoteGroup = await createEvolutionGroup(env, { subject: editor.subject, description: editor.description, participants });
            await upsertWhatsappGroups(env, [remoteGroup]);
            await updateWhatsappGroupRecord(env, remoteGroup.group_jid, editor);
            await updateEvolutionParticipants(env, remoteGroup.group_jid, [participants[participants.length - 1]], 'promote').catch(() => null);
            return json({ ok: true, group: remoteGroup });
        }

        if (action === 'save_group') {
            const groupJid = String(body.group_jid || '');
            if (!groupJid) throw new Error('group_jid obrigatório.');
            const editor = normalizeEditorPayload(body);
            const current = await db.prepare("SELECT subject, description FROM whatsapp_groups WHERE group_jid = ?").bind(groupJid).first();
            if (current && (current.subject !== editor.subject || current.description !== editor.description)) {
                await updateEvolutionGroup(env, groupJid, { subject: editor.subject, description: editor.description });
            }
            await updateWhatsappGroupRecord(env, groupJid, editor);
            await logWhatsappAction(env, { group_jid: groupJid, action_type: 'save_group', initiated_by: user.id, summary: `Grupo ${editor.subject} salvo` });
            return json({ ok: true });
        }

        if (action === 'archive_group') {
            const groupJid = String(body.group_jid || '');
            await db.prepare("UPDATE whatsapp_groups SET is_archived = 1, is_active = 0, is_public = 0 WHERE group_jid = ?").bind(groupJid).run();
            await logWhatsappAction(env, { group_jid: groupJid, action_type: 'archive_group', initiated_by: user.id, summary: 'Grupo arquivado' });
            return json({ ok: true });
        }

        if (action === 'delete_group_local') {
            const groupJid = String(body.group_jid || '');
            await db.prepare("DELETE FROM whatsapp_groups WHERE group_jid = ?").bind(groupJid).run();
            await db.prepare("DELETE FROM whatsapp_group_participants WHERE group_jid = ?").bind(groupJid).run();
            return json({ ok: true });
        }

        if (action === 'enqueue_group_backfill') {
            const groupJid = String(body.group_jid || '');
            const group = await db.prepare("SELECT * FROM whatsapp_groups WHERE group_jid = ?").bind(groupJid).first();
            if (!group) throw new Error('Grupo não encontrado.');
            const { queueItems, matchingProducts } = await buildGroupBackfillQueueItems({ env, db, group, limit: Number(body.limit || 20) });
            if (queueItems.length) await enqueueDispatchQueueItems(env, queueItems);
            return json({ ok: true, queued: queueItems.length, matched: matchingProducts?.length || 0 });
        }

        if (action === 'clear_dispatch_queue') {
            const requestedStatuses = Array.isArray(body.statuses) ? body.statuses.map((status) => String(status || '').trim()).filter(Boolean) : [];
            const defaultStatuses = ['pending', 'processing'];
            const statuses = requestedStatuses.length ? requestedStatuses : defaultStatuses;
            const placeholders = statuses.map(() => '?').join(',');
            const result = await db.prepare(`UPDATE whatsapp_dispatch_queue SET status = 'cancelled', error_message = ? WHERE status IN (${placeholders})`).bind('Limpeza manual de fila', ...statuses).run();
            await logWhatsappAction(env, {
                action_type: 'clear_dispatch_queue',
                initiated_by: user.id,
                summary: `Fila limpa (${statuses.join(', ')})`,
                payload: { statuses, changes: result?.meta?.changes || 0 },
            });
            return json({ ok: true, statuses, cancelled: result?.meta?.changes || 0 });
        }

        if (action === 'inspect_dispatch_duplicates') {
            const hours = Math.max(1, Math.min(168, Number(body.hours || 24)));
            const sinceIso = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
            let logs = [];
            try {
                const { results } = await db.prepare("SELECT group_jid, channel, product_id, product_signature, sent_at, created_at, payload FROM whatsapp_dispatch_logs WHERE status = 'sent' AND sent_at >= ? ORDER BY sent_at DESC LIMIT 4000").bind(sinceIso).all();
                logs = results || [];
            } catch (error) {
                const { results } = await db.prepare("SELECT group_jid, channel, product_id, sent_at, created_at, payload FROM whatsapp_dispatch_logs WHERE status = 'sent' AND sent_at >= ? ORDER BY sent_at DESC LIMIT 4000").bind(sinceIso).all();
                logs = results || [];
            }

            const seen = new Map();
            for (const row of logs) {
                const payload = parsePayloadSafe(row.payload);
                const signature = String(row.product_signature || payload.product_signature || row.product_id || '').trim();
                if (!signature) continue;
                const key = `${row.channel || 'whatsapp'}:${row.group_jid || 'default'}:${signature}`;
                if (!seen.has(key)) {
                    seen.set(key, {
                        key,
                        count: 0,
                        channel: row.channel || 'whatsapp',
                        group_jid: row.group_jid || null,
                        product_signature: signature,
                        first_seen: row.sent_at || row.created_at || null,
                        last_seen: row.sent_at || row.created_at || null,
                    });
                }
                const entry = seen.get(key);
                entry.count += 1;
                const rowDate = row.sent_at || row.created_at || null;
                if (rowDate && (!entry.first_seen || rowDate < entry.first_seen)) entry.first_seen = rowDate;
                if (rowDate && (!entry.last_seen || rowDate > entry.last_seen)) entry.last_seen = rowDate;
            }

            const duplicates = Array.from(seen.values())
                .filter((entry) => entry.count > 1)
                .sort((a, b) => b.count - a.count)
                .slice(0, 80);

            return json({
                ok: true,
                window_hours: hours,
                scanned: logs.length,
                duplicate_count: duplicates.length,
                duplicates,
            });
        }

        if (action === 'refresh_participants') {
            const groupJid = body.group_jid;
            const participants = await fetchEvolutionParticipants(env, groupJid);
            await replaceWhatsappParticipants(env, groupJid, participants);
            return json({ ok: true, count: participants.length });
        }

        if (action === 'send_test') {
            const res = await sendEvolutionText(env, body.group_jid, body.text || 'Teste painel.');
            return json({ ok: true, res });
        }

        if (action === 'check_general_pool_capacity') {
            const summary = await runWhatsappGeneralPoolMaintenance(env, {
                initiatedBy: user.id || 'admin',
                threshold: Number(body.threshold || env.WHATSAPP_GROUP_ROTATION_THRESHOLD || 0) || undefined,
                capacityLimit: Number(body.capacity_limit || env.WHATSAPP_GROUP_CAPACITY_LIMIT || 0) || undefined,
            });
            return json({ ok: true, summary });
        }

        throw new Error(`Ação ${action} não implementada.`);
    } catch (e) {
        return json({ error: e.message }, 500);
    }
}
