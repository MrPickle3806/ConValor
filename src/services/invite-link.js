(function (CV) {
  "use strict";

  const defaultPassword = "Mudar@123";
  const saltSize = 16;
  const ivSize = 12;
  const dataOffset = saltSize + ivSize;
  const encode = value => new TextEncoder().encode(value);
  const validToken = token => typeof token === "string" && /^[A-Za-z0-9_-]{32,160}$/.test(token);
  const validProtectedToken = token => typeof token === "string" && /^[A-Za-z0-9_-]{102,272}$/.test(token);
  const validPassword = password => typeof password === "string" && password.length >= 8 && password.length <= 128;

  async function inviteKey(password, salt) {
    const material = await crypto.subtle.importKey("raw", encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
      material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
    );
  }

  async function protect(token, password) {
    const salt = crypto.getRandomValues(new Uint8Array(saltSize));
    const iv = crypto.getRandomValues(new Uint8Array(ivSize));
    const key = await inviteKey(password, salt);
    const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encode(token)));
    const bytes = new Uint8Array(dataOffset + ciphertext.byteLength);
    bytes.set(salt);
    bytes.set(iv, saltSize);
    bytes.set(ciphertext, dataOffset);
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  async function unlock(token, password) {
    if (!validProtectedToken(token) || !validPassword(password)) {
      throw new Error("Informe a senha inicial do convite.");
    }
    try {
      const bytes = Uint8Array.from(atob(token.replace(/-/g, "+").replace(/_/g, "/")), character => character.charCodeAt(0));
      const salt = bytes.subarray(0, saltSize);
      const iv = bytes.subarray(saltSize, dataOffset);
      const key = await inviteKey(password, salt);
      const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, bytes.subarray(dataOffset));
      const otp = new TextDecoder("utf-8", { fatal: true }).decode(decrypted);
      if (validToken(otp)) return otp;
    } catch (_) {
      // O Supabase só recebe o token depois de o link ser aberto com a senha inicial.
    }
    throw new Error("Senha inicial incorreta ou convite inválido.");
  }

  CV.InviteLink = { defaultPassword, validToken, validProtectedToken, validPassword, protect, unlock };
})(window.CV);
