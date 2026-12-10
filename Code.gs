// Aerosim sign-ups. Paste this into Extensions > Apps Script on your Google Sheet.
// Do NOT upload this file to GitHub. It stays in your Google account.
// Set SITE_URL to your GitHub Pages address (no trailing slash), then deploy as a Web App
// (Execute as: Me, Who has access: Anyone).
const SITE_URL = 'https://YOUR-USERNAME.github.io/YOUR-REPO';

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName('Signups');
  if (!s) { s = ss.insertSheet('Signups'); s.appendRow(['Time', 'Email', 'Password (test only)', 'Salt', 'Password hash', 'Token', 'Status']); }
  return s;
}

function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  const email = String(d.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return ContentService.createTextOutput('bad email');
  const s = sheet_(), rows = s.getDataRange().getValues();
  let token = '';
  for (let i = 1; i < rows.length; i++) if (rows[i][1] === email) token = rows[i][5];
  if (!token) {
    token = Utilities.getUuid();
    s.appendRow([new Date(), email, d.password || '', d.salt || '', d.hash || '', token, 'pending']);
  }
  const link = ScriptApp.getService().getUrl() + '?verify=' + token;
  MailApp.sendEmail({ to: email, subject: 'Verify your Aerosim sign-up',
    body: 'Thanks for signing up to Aerosim.\n\nVerify your email here:\n' + link + '\n\nIf you did not sign up, ignore this email.' });
  return ContentService.createTextOutput('ok');
}

function doGet(e) {
  const t = e.parameter.verify, s = sheet_(), rows = s.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (t && rows[i][5] === t) {
      s.getRange(i + 1, 7).setValue('verified');
      return HtmlService.createHtmlOutput('<script>window.top.location.href="' + SITE_URL + '/thanks.html";</script>');
    }
  }
  return HtmlService.createHtmlOutput('This verification link is not valid.');
}
