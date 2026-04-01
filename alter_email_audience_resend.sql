alter table public.email_audience
  add column if not exists newsletter_confirm_token text null,
  add column if not exists newsletter_confirm_sent_at timestamptz null,
  add column if not exists newsletter_subscribed_at timestamptz null,
  add column if not exists onboarding_email_sent_at timestamptz null;

create unique index if not exists email_audience_newsletter_confirm_token_key
  on public.email_audience (newsletter_confirm_token)
  where newsletter_confirm_token is not null;
