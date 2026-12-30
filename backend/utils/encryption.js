const CryptoJS = require('crypto-js');

const { encryptionKey } = require('../config/secrets');

const encrypt = (text) => {
  if (!text) return '';
  return CryptoJS.AES.encrypt(text, encryptionKey()).toString();
};

const decrypt = (ciphertext) => {
  if (!ciphertext) return '';
  const bytes = CryptoJS.AES.decrypt(ciphertext, encryptionKey());
  return bytes.toString(CryptoJS.enc.Utf8);
};

module.exports = { encrypt, decrypt };
