import { json } from './_lib.js';

export default async function handler(req, res) {
  return json(res, 200, {
    vapidPublicKey: process.env.VAPID_PUBLIC_KEY || null,
    pinRequired: Boolean(process.env.EDIT_PIN),
  });
}
