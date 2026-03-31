export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    const {
      company_name = '',
      contact_name = '',
      email = '',
      phone = '',
      website = '',
      budget = '',
      message = '',
      hp = '',
    } = body || {};

    if (hp) {
      return json({ ok: true });
    }

    if (!company_name || !contact_name || !email || !phone || !message) {
      return json({ error: 'Campos obrigatorios faltando.' }, 400);
    }

    const resendApiKey = context.env.RESEND_API_KEY;
    const toEmail = context.env.CONTACT_TO_EMAIL || 'contato@redebrasilofertas.com.br';
    const fromEmail = context.env.CONTACT_FROM_EMAIL || 'Site Rede Brasil <onboarding@resend.dev>';

    if (!resendApiKey) {
      return json({ error: 'RESEND_API_KEY nao configurada no ambiente.' }, 500);
    }

    const clean = (value) => String(value || '').replace(/[<>]/g, '').trim();
    const cCompany = clean(company_name);
    const cName = clean(contact_name);
    const cEmail = clean(email);
    const cPhone = clean(phone);
    const cWebsite = clean(website);
    const cBudget = clean(budget);
    const cMessage = clean(message);

    const html = `
      <h2>Novo contato comercial (site)</h2>
      <p><strong>Empresa:</strong> ${cCompany}</p>
      <p><strong>Responsavel:</strong> ${cName}</p>
      <p><strong>Email:</strong> ${cEmail}</p>
      <p><strong>Telefone:</strong> ${cPhone}</p>
      <p><strong>Site:</strong> ${cWebsite || '-'}</p>
      <p><strong>Faixa de investimento:</strong> ${cBudget || '-'}</p>
      <p><strong>Mensagem:</strong></p>
      <p>${cMessage.replace(/\n/g, '<br/>')}</p>
    `;

    const text = [
      'Novo contato comercial (site)',
      `Empresa: ${cCompany}`,
      `Responsavel: ${cName}`,
      `Email: ${cEmail}`,
      `Telefone: ${cPhone}`,
      `Site: ${cWebsite || '-'}`,
      `Faixa de investimento: ${cBudget || '-'}`,
      'Mensagem:',
      cMessage,
    ].join('\n');

    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        reply_to: cEmail,
        subject: `Novo lead comercial: ${cCompany}`,
        html,
        text,
      }),
    });

    const resendData = await resendResponse.json().catch(() => null);
    if (!resendResponse.ok) {
      return json(
        { error: resendData?.message || 'Falha ao enviar email com Resend.' },
        500
      );
    }

    return json({ ok: true, id: resendData?.id || null });
  } catch (err) {
    return json({ error: err.message || 'Erro interno.' }, 500);
  }
}

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}
