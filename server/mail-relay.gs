// Phron's mail relay: sends Phron's emails from a Gmail account, so no domain is needed.
// Paste into script.google.com while signed in to the sending account, add a script property
// called RELAY_SECRET, run "authorise" once, then Deploy > New deployment > Web app
// (Execute as: Me. Who has access: Anyone).

function doPost(e) {
  try {
    const secret = PropertiesService.getScriptProperties().getProperty("RELAY_SECRET");
    const m = JSON.parse(e.postData.contents);
    if (!secret || m.secret !== secret) return reply({ ok: false, error: "not allowed" });
    if (String(m.to).indexOf(",") !== -1) return reply({ ok: false, error: "one address at a time" });
    MailApp.sendEmail({ to: m.to, subject: m.subject, body: m.text, htmlBody: m.html, name: "Phron" });
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  }
}

function reply(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Run once from the editor: it asks for permission to send, and mails the account itself.
function authorise() {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), "Phron relay test", "The relay can send mail.");
}
