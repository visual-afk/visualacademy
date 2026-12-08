export async function sendEmail(env, opts) {
    const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            from: env.FROM_EMAIL,
            to: Array.isArray(opts.to) ? opts.to : [opts.to],
            cc: opts.cc,
            subject: opts.subject,
            html: opts.html,
        }),
    });
    if (!res.ok) {
        throw new Error(`Resend 발송 실패 (${res.status}): ${await res.text()}`);
    }
}
