import { describe, expect, it } from "vitest";
import { classifyInboundEmail } from "../../supabase/functions/receive-email/spam-filter";

describe("Filtrage des emails entrants", () => {
  it("isole une demande de mot de passe avec lien", () => {
    expect(classifyInboundEmail({ subject: "Vérification", text: "Veuillez confirmer votre mot de passe sur https://fraude.example" }).isSpam).toBe(true);
  });
  it("isole une menace de suspension urgente", () => {
    expect(classifyInboundEmail({ subject: "Urgent", text: "Votre compte sera suspendu dans 24 heures" }).isSpam).toBe(true);
  });
  it("isole les liens dont la destination est trompeuse", () => {
    expect(classifyInboundEmail({ subject: "Lien", text: "Consultez le site", html: '<a href="https://fraude.example">https://outlook.com</a>' }).isSpam).toBe(true);
  });
  it("isole les formulaires actifs", () => {
    expect(classifyInboundEmail({ subject: "Connexion", text: "Connectez-vous", html: '<form><input type="password"></form>' }).isSpam).toBe(true);
  });
  it("conserve une demande de coaching avec lien et urgence", () => {
    expect(classifyInboundEmail({ subject: "Séance urgente", text: "Bonjour Anaïs, peut-on déplacer la séance ? Mon parcours : https://sport.example/profil" }).isSpam).toBe(false);
  });
  it("conserve une discussion de paiement légitime", () => {
    expect(classifyInboundEmail({ subject: "Paiement", text: "Bonjour, mon paiement a été rejeté. Peut-on régler à la prochaine séance ?" }).isSpam).toBe(false);
  });
  it("isole un lien avec un utilisateur masquant la destination", () => {
    expect(classifyInboundEmail({ subject: "Facture", text: "https://outlook.com@fraude.example/connexion" }).isSpam).toBe(true);
  });
});