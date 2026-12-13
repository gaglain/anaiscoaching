export interface SpamInput {
  subject: string;
  text: string;
  html?: string;
}

/** Conservative, explainable checks: no sender allowlist bypasses phishing checks. */
export function classifyInboundEmail({ subject, text, html = "" }: SpamInput) {
  const content = `${subject}\n${text}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const reasons: string[] = [];
  const credentialRequest = /(?:verifi\w*|confirm\w*|saisi\w*|renseign\w*|updat\w*|verify|enter|validate).{0,90}(?:mot de passe|password|identifiants|credentials|carte bancaire|credit card)/s.test(content);
  const threat = /(?:compte|account|paiement|payment|colis|parcel).{0,70}(?:suspend|bloqu|block|desactiv|expire|expir|reject|rejete)/s.test(content);
  const urgent = /\b(?:urgent|immediatement|immediately|derniere relance|final warning|24 heures|24 hours)\b/.test(content);
  const urls = [...text.matchAll(/https?:\/\/[^\s<>"']+/gi)].map(m => m[0]);
  const anchors = [...html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  urls.push(...anchors.map(m => m[1]));
  const hasLink = urls.length > 0;
  if (credentialRequest && hasLink) reasons.push("Demande d’identifiants ou de coordonnées bancaires avec un lien");
  if (threat && (urgent || hasLink)) reasons.push("Menace de blocage ou d’expiration avec urgence ou lien");
  if (/(?:vous avez gagne|you have won|lottery winner|heritage.{0,40}millions|heritage.{0,40}million|beneficiaire.{0,40}millions)/s.test(content) && hasLink) reasons.push("Promesse de gain ou d’héritage avec un lien");
  for (const url of urls) {
    try {
      const parsed = new URL(url);
      if (parsed.username || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(parsed.hostname)) {
        reasons.push("Lien masqué ou pointant vers une adresse IP");
        break;
      }
    } catch { /* Malformed URLs are not followed. */ }
  }
  for (const [, href, label] of anchors) {
    const visibleUrl = label.replace(/<[^>]*>/g, "").trim();
    if (!/^https?:\/\//i.test(visibleUrl)) continue;
    try {
      if (new URL(visibleUrl).hostname !== new URL(href).hostname) {
        reasons.push("Le lien affiché ne correspond pas à sa destination");
        break;
      }
    } catch { /* Ignore labels that are not complete URLs. */ }
  }
  if (/<(?:form|input|iframe|script)\b/i.test(html)) reasons.push("Formulaire ou contenu actif dans l’email");
  return { isSpam: reasons.length > 0, reasons };
}