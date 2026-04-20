
function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendResendEmail(env, payload) {
  const resendApiKey = env.RESEND_API_KEY;
  const fromEmail = env.EMAIL_FROM || env.CONTACT_FROM_EMAIL || 'Rede Brasil <onboarding@resend.dev>';

  if (!resendApiKey) throw new Error('RESEND_API_KEY não configurada.');

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [payload.to],
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
      reply_to: payload.reply_to || env.EMAIL_REPLY_TO || env.CONTACT_TO_EMAIL || undefined,
    }),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || 'Falha ao enviar email com Resend.');
  return data;
}

export function getBaseUrl(request, env) {
  return env.PUBLIC_SITE_URL || new URL(request.url).origin;
}

export function generateConfirmToken() {
  return crypto.randomUUID().replace(/-/g, '');
}

export async function sendNewsletterConfirmationEmail(env, request, audience) {
  const baseUrl = getBaseUrl(request, env);
  const fullName = escapeHtml(audience.full_name || audience.email.split('@')[0]);
  const confirmUrl = `${baseUrl}/api/email-confirm?token=${encodeURIComponent(audience.newsletter_confirm_token)}`;

  return sendResendEmail(env, {
    to: audience.email,
    subject: 'Confirme sua inscrição para receber promoções',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a">
        <h1 style="font-size:24px;margin:0 0 12px">Confirme sua inscrição</h1>
        <p style="font-size:15px;line-height:1.6;margin:0 0 16px">Olá, ${fullName}.</p>
        <p style="font-size:15px;line-height:1.6;margin:0 0 24px">
          Clique no botão abaixo para confirmar que deseja receber promoções e novidades da Rede Brasil Ofertas.
        </p>
        <a href="${confirmUrl}" style="display:inline-block;background:#ff6a00;color:#fff;text-decoration:none;padding:14px 22px;border-radius:12px;font-weight:700">
          Confirmar inscrição
        </a>
        <p style="font-size:13px;line-height:1.6;margin:24px 0 0;color:#64748b">
          Se você não pediu esse cadastro, pode ignorar este e-mail.
        </p>
      </div>
    `,
    text: [
      'Confirme sua inscrição',
      '',
      `Acesse este link para confirmar: ${confirmUrl}`,
      '',
      'Se você não pediu esse cadastro, pode ignorar este e-mail.',
    ].join('\n'),
  });
}

export async function sendAccountConfirmationEmail(env, request, user) {
  const baseUrl = getBaseUrl(request, env);
  const fullName = escapeHtml(user.full_name || user.email.split('@')[0]);
  const confirmUrl = `${baseUrl}/api/auth/confirm?token=${encodeURIComponent(user.confirmation_token)}`;

  return sendResendEmail(env, {
    to: user.email,
    subject: 'Confirme sua conta na Rede Brasil Ofertas',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a">
        <h1 style="font-size:24px;margin:0 0 12px">Falta pouco!</h1>
        <p style="font-size:15px;line-height:1.6;margin:0 0 16px">Olá, ${fullName}.</p>
        <p style="font-size:15px;line-height:1.6;margin:0 0 24px">
          Obrigado por se cadastrar na Rede Brasil. Para ativar sua conta e começar a aproveitar todas as ofertas e favoritos, confirme seu e-mail clicando no botão abaixo:
        </p>
        <a href="${confirmUrl}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:14px 22px;border-radius:12px;font-weight:700">
          Ativar minha conta
        </a>
        <p style="font-size:13px;line-height:1.6;margin:24px 0 0;color:#64748b">
          Se você não criou esta conta, basta ignorar este e-mail.
        </p>
      </div>
    `,
    text: [
      'Ative sua conta na Rede Brasil Ofertas',
      '',
      `Acesse este link para confirmar seu e-mail: ${confirmUrl}`,
      '',
      'Se você não criou esta conta, basta ignorar este e-mail.',
    ].join('\n'),
  });
}

export async function sendOnboardingEmail(env, audience, variant = 'welcome') {
  const fullName = escapeHtml(audience.full_name || audience.email.split('@')[0]);

  const variants = {
    signup_pending: {
      subject: 'Recebemos seu cadastro na Rede Brasil Ofertas',
      intro: `Olá, ${fullName}. Seu cadastro foi criado com sucesso.`,
      body: 'Agora confirme o endereço de e-mail no link enviado pelo fluxo de autenticação para ativar totalmente sua conta.',
    },
    welcome: {
      subject: 'Bem-vindo(a) à Rede Brasil Ofertas',
      intro: `Olá, ${fullName}. Sua conta já está conectada conosco.`,
      body: 'A partir de agora vamos conseguir personalizar melhor sua experiêcia, favoritos e futuras comunicações.',
    },
  };

  const selected = variants[variant] || variants.welcome;

  return sendResendEmail(env, {
    to: audience.email,
    subject: selected.subject,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a">
        <h1 style="font-size:24px;margin:0 0 12px">${selected.subject}</h1>
        <p style="font-size:15px;line-height:1.6;margin:0 0 16px">${selected.intro}</p>
        <p style="font-size:15px;line-height:1.6;margin:0">${selected.body}</p>
      </div>
    `,
    text: [selected.subject, '', selected.intro, '', selected.body].join('\n'),
  });
}

export async function markOnboardingEmailSent(env, email) {
  const db = env.DB;
  if (!db) return;
  await db.prepare("UPDATE email_audience SET onboarding_email_sent_at = CURRENT_TIMESTAMP WHERE email = ?").bind(email).run();
}
