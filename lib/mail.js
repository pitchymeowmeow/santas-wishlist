const nodemailer = require("nodemailer");

let transporter;
const configured = () =>
  !!(
    process.env.GMAIL_USER &&
    (process.env.GMAIL_APP_PASSWORD || process.env.GMAIL_REFRESH_TOKEN)
  );

function getTransporter() {
  if (transporter) return transporter;
  if (process.env.GMAIL_REFRESH_TOKEN) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        type: "OAuth2",
        user: process.env.GMAIL_USER,
        clientId: process.env.GMAIL_CLIENT_ID,
        clientSecret: process.env.GMAIL_CLIENT_SECRET,
        refreshToken: process.env.GMAIL_REFRESH_TOKEN,
      },
    });
  } else {
    transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: process.env.GMAIL_USER,
        pass: String(process.env.GMAIL_APP_PASSWORD).replace(/\s+/g, ""),
      },
    });
  }
  return transporter;
}

async function sendMail({ to, subject, html, text }) {
  if (!configured()) {
    if (process.env.NODE_ENV === "production")
      throw new Error("Gmail is not configured on the server.");
    // Development fallback so you can test without Gmail. NEVER enabled in production.
    console.log(
      `\n[DEV MAIL – Gmail not configured]\nTo: ${to}\nSubject: ${subject}\n${text}\n`,
    );
    return;
  }
  await getTransporter().sendMail({
    from: `"Santa's Wishlist" <${process.env.GMAIL_USER}>`,
    to,
    subject,
    html,
    text,
  });
}

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const safeHref = (u) => {
  try {
    const x = new URL(u);
    return ["http:", "https:"].includes(x.protocol) ? esc(x.toString()) : "#";
  } catch {
    return "#";
  }
};

const shell = (
  inner,
) => `<!doctype html><html><body style="margin:0;padding:0;background:#F8F1E5;font-family:Arial,Helvetica,sans-serif;color:#2b2b2b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F8F1E5;padding:24px 0"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFDF7;border-radius:16px;overflow:hidden;border:2px solid #D4AF37">
<tr><td style="background:#A61B29;padding:26px 20px;text-align:center;color:#FFFDF7">
<div style="font-size:44px;line-height:1">🎅 🎄 🎁</div>
<div style="font-family:Georgia,serif;font-size:28px;font-weight:bold;margin-top:8px">Santa's Wishlist</div>
<div style="color:#D4AF37;letter-spacing:6px;font-size:14px;margin-top:6px">❄ ❄ ❄ ❄ ❄</div></td></tr>
<tr><td style="padding:28px 28px 8px">${inner}</td></tr>
<tr>
  <td style="background:#14532D;color:#FFFDF7;text-align:center;padding:20px;font-size:14px">
    <div style="font-size:28px;margin-bottom:8px">
      🎅 🎄 🎆
    </div>
    <b>Merry Christmas and Happy New Year!</b>
  </td>
</tr>
</table></td></tr></table></body></html>`;

function otpEmail({ to, name, code }) {
  const html =
    shell(`<h2 style="margin:0 0 12px;color:#A61B29">Ho Ho Ho, ${esc(name)}!</h2>
<p>Use this code to verify your Gmail address:</p>
<p style="text-align:center;margin:24px 0"><span style="display:inline-block;background:#14532D;color:#D4AF37;font-size:34px;letter-spacing:10px;padding:14px 22px;border-radius:12px;font-weight:bold">${esc(code)}</span></p>
<p>This code expires in <b>5 minutes</b>. If you didn't ask for it, you can safely ignore this email.</p>`);
  return {
    to,
    subject: "🎄 Your Santa's Wishlist verification code",
    html,
    text: `Hi ${name}, your Santa's Wishlist verification code is ${code}. It expires in 5 minutes.`,
  };
}

function inviteEmail({ to, name, token }) {
  const baseUrl = (process.env.APP_URL || "http://localhost:3000").replace(
    /\/+$/,
    "",
  );

  const url = `${baseUrl}/setup-password?token=${encodeURIComponent(token)}`;

  const html = shell(`
    <h2 style="margin:0 0 12px;color:#A61B29">
      Ho Ho Ho, ${esc(name)}!
    </h2>

    <p>
      You've been added to this year's Secret Santa gift exchange.
    </p>

    <p>
      Click the button below to create your password and activate your account.
      No verification code is needed.
    </p>

    <p style="text-align:center;margin:24px 0">
      <a href="${safeHref(url)}"
         style="background:#A61B29;color:#FFFDF7;padding:12px 26px;border-radius:999px;text-decoration:none;font-weight:bold">
        Set Up My Account
      </a>
    </p>

    <p>
      This invitation link expires after 24 hours and can only be used once.
    </p>

    <p>
      After setting up your password, log in using your full name and password.
    </p>
  `);

  return {
    to,
    subject: "🎅 You’ve been invited to Santa’s Wishlist",
    html,
    text: `Hi ${name}, you've been added to Santa's Wishlist. Create your password using this link: ${url}. The link expires after 24 hours and can only be used once.`,
  };
}

function passwordResetEmail({ name, resetUrl }) {
  const html = shell(`
    <h2 style="margin:0 0 12px;color:#A61B29">
      Hello, ${esc(name)}!
    </h2>

    <p>
      We received a request to reset your Santa's Wishlist account password.
    </p>

    <p>
      Click the button below to create a new password.
    </p>

    <p style="text-align:center;margin:24px 0">
      <a href="${safeHref(resetUrl)}"
         style="background:#A61B29;color:#FFFDF7;padding:12px 26px;border-radius:999px;text-decoration:none;font-weight:bold">
        Reset My Password
      </a>
    </p>

    <p>
      This link expires after 1 hour and can only be used once.
    </p>

    <p>
      If you did not request this password reset, you can safely ignore this email.
      Your current password will remain unchanged.
    </p>
  `);

  return {
    subject: "🎅 Reset Your Santa’s Wishlist Password",
    html,
    text: `Hello ${name}, reset your Santa's Wishlist password using this link: ${resetUrl}. This link expires after 1 hour and can only be used once. If you did not request this, ignore this email.`,
  };
}

function assignmentEmail({ to, giverName, recipientName, items }) {
  const itemsHtml = items.length
    ? items
        .map((it, i) => {
          const links = it.links
            .map(
              (l) => `
<td style="padding:6px;vertical-align:top;width:33%" align="center">
${l.image ? `<a href="${safeHref(l.url)}"><img src="${safeHref(l.image)}" alt="${esc(it.name)}" width="120" style="max-width:120px;max-height:120px;border-radius:8px;border:1px solid #D4AF37;object-fit:cover"></a>` : `<a href="${safeHref(l.url)}" style="display:inline-block;width:120px;height:90px;line-height:90px;background:#F8F1E5;border-radius:8px;border:1px dashed #D4AF37;font-size:34px;text-decoration:none">🎁</a>`}
<div style="font-size:12px;margin-top:4px"><a href="${safeHref(l.url)}" style="color:#14532D">Open product link</a></div></td>`,
            )
            .join("");

          return `<div style="border:1px solid #D4AF37;border-radius:12px;padding:14px;margin:12px 0;background:#fff">
<div style="font-weight:bold;color:#14532D;font-size:16px">🎁 Wishlist Item ${i + 1}: ${esc(it.name)}</div>
${it.description ? `<div style="font-size:13px;color:#555;margin-top:8px;white-space:pre-wrap"><b>Description:</b> ${esc(it.description)}</div>` : ""}
${it.links.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px"><tr>${links}</tr></table>` : '<div style="font-size:13px;color:#777;margin-top:6px">No product links provided.</div>'}
</div>`;
        })
        .join("")
    : "<p>They have not listed any items yet.</p>";

  const html =
    shell(`<h2 style="margin:0 0 8px;color:#A61B29">Ho Ho Ho! Merry Christmas, ${esc(giverName)}!</h2>
<p>Hanggang ₱500 mu ing bunutan!</p>
<p>This Christmas, you have been assigned to give a gift to:</p>
<div style="background:#FFF5D6;border:2px dashed #D4AF37;border-radius:14px;padding:16px;text-align:center;margin:14px 0">
<div style="color:#A61B29;letter-spacing:2px;font-size:12px;font-weight:bold">ANG NABUNOT MO AY SI:</div>
<div style="font-family:Georgia,serif;font-size:26px;font-weight:bold;color:#14532D;margin-top:6px">${esc(recipientName)}</div></div>
<p style="margin-bottom:0"><b>Here is their Christmas Wishlist:</b></p>${itemsHtml}

<p style="margin-top:24px">
  <b>Tandaan na wag pagsasabi ang nabunot!</b>
</p>

<p style="margin-top:24px">
  Keep your assigned person a secret! This is a Secret Santa gift exchange, so don't reveal who you are giving a gift to. Enjoy the holiday season and have fun shopping for your recipient!
</p>`);

  const text = [
    `Ho Ho Ho! Merry Christmas, ${giverName}!`,
    "",
    `You have been assigned to give a gift to: ${recipientName}`,
    "",
    "Their wishlist:",
    ...items.flatMap((it, i) => [
      `${i + 1}. ${it.name}`,
      ...(it.description ? [`   Description: ${it.description}`] : []),
      ...it.links.map((l) => `   ${l.url}`),
    ]),
    "",
    "Keep your assigned person a secret!",
    "Love, Santa's Wishlist Team",
  ].join("\n");

  return {
    to,
    subject: "🎅 Your Secret Santa Assignment Is Here!",
    html,
    text,
  };
}

function cancellationEmail({ to, name, recipientName }) {
  const html = shell(`
    <h2 style="margin:0 0 12px;color:#A61B29">
      Hello, ${esc(name)}!
    </h2>

    <p>
      We have an important update about your Secret Santa gift exchange.
    </p>

    <div style="background:#FFF5D6;border:2px dashed #D4AF37;border-radius:14px;padding:16px;margin:18px 0;text-align:center">
      <div style="font-size:22px">🎄 🎅 🎄</div>
      <h3 style="color:#A61B29;margin:10px 0">
        Previous Draw Cancelled
      </h3>
      <p style="margin-bottom:0">
        Uulitin and pagddraw ng Monito at Monita. 
      </p>

      <p style="margin-top:16px;font-weight:bold;color:#A61B29">
        Hindi si ${esc(recipientName)} ang nabunot mo.
      </p>
    </div>

    <p>
      Please disregard your previous recipient assignment.
      It is no longer valid.
    </p>

    <p>
      Santa will randomly assign new recipients once the draw is started again.
      You will receive another email with your new assignment.
    </p>

    <p>
      Thank you for your understanding!
    </p>
  `);

  return {
    to,
    subject: "🎄 Important Update: Your Secret Santa Draw Has Been Cancelled",
    html,
    text: `Hello ${name},

The previous Secret Santa draw has been cancelled.

${recipientName} is not your Monita/Monito.

Please disregard your previous recipient assignment. It is no longer valid.

Santa will randomly assign new recipients once the draw is started again. You will receive another email with your new assignment.

Thank you for your understanding!

Love,
Santa's Wishlist Team`,
  };
}

module.exports = {
  sendMail,
  otpEmail,
  inviteEmail,
  passwordResetEmail,
  assignmentEmail,
  cancellationEmail,
  configured,
};
