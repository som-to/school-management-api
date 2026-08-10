interface EmailTemplateOptions {
  preheader: string;
  heading: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  footnote: string;
}

/**
 * Table-based "bulletproof" layout with inline styles only — Outlook/older
 * webmail clients strip <style> blocks and mis-render flex/grid, so every
 * rule here has to survive as an inline attribute.
 */
export function renderEmailTemplate({ preheader, heading, bodyHtml, ctaLabel, ctaUrl, footnote }: EmailTemplateOptions): string {
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${heading}</title>
  </head>
  <body style="margin:0; padding:0; background-color:#F0F4FA; font-family:'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
    <span style="display:none; max-height:0; overflow:hidden;">${preheader}</span>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F0F4FA; padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="width:480px; max-width:100%; background-color:#FFFFFF; border-radius:16px; overflow:hidden; box-shadow:0 12px 32px rgba(16,24,40,0.12);">
            <tr>
              <td style="background:linear-gradient(135deg, #0A3D7A 0%, #1877F2 100%); padding:28px 32px;">
                <span style="font-size:20px; font-weight:700; color:#FFFFFF; letter-spacing:-0.02em;">SchoolSync</span>
              </td>
            </tr>
            <tr>
              <td style="padding:36px 32px 8px 32px;">
                <h1 style="margin:0 0 12px 0; font-size:20px; line-height:1.3; color:#1A1D23;">${heading}</h1>
                <div style="font-size:15px; line-height:1.6; color:#6B7280;">${bodyHtml}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 32px;">
                <table role="presentation" cellpadding="0" cellspacing="0">
                  <tr>
                    <td align="center" style="border-radius:10px; background-color:#F0A500;">
                      <a
                        href="${ctaUrl}"
                        target="_blank"
                        style="display:inline-block; padding:13px 28px; font-size:15px; font-weight:600; color:#1A1D23; text-decoration:none; border-radius:10px;"
                        >${ctaLabel}</a
                      >
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px 32px 32px;">
                <p style="margin:0 0 8px 0; font-size:13px; line-height:1.6; color:#6B7280;">
                  If the button above doesn't work, copy and paste this link into your browser:
                </p>
                <p style="margin:0; font-size:13px; line-height:1.6; word-break:break-all;">
                  <a href="${ctaUrl}" style="color:#1877F2; text-decoration:underline;">${ctaUrl}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px; background-color:#F0F4FA; border-top:1px solid #E2E8F0;">
                <p style="margin:0; font-size:12px; line-height:1.5; color:#6B7280;">${footnote}</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
