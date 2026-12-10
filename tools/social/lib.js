// Shared dates for the social clips. The Daily turns over at midnight Pacific (js/ui-ranked.js).
'use strict';
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const DAILY_START = '2026-11-12';

function pacificToday(now) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(now || new Date());
}

function dayNo(date) {
  const n = Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(DAILY_START + 'T00:00:00Z')) / 86400000);
  return Math.max(1, n + 1);
}

// Even Pacific dates: Vault. Odd dates: Head to Head. Daily runs every day.
function rotateMode(date) {
  const n = Math.round(Date.parse(date + 'T00:00:00Z') / 86400000);
  return n % 2 === 0 ? 'vault' : 'h2h';
}

function hash(s) {
  let h = 0;
  for (let i = 0; i < String(s).length; i++) h = (h * 33 + String(s).charCodeAt(i)) >>> 0;
  return h;
}

function clean(s) {
  return String(s == null ? '' : s).replace(/[\u2012\u2013\u2014\u2015]/g, ', ').replace(/\s+/g, ' ').trim();
}

function tagify(s) {
  return clean(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '');
}

function prettyDate(date) {
  const d = new Date(date + 'T12:00:00Z');
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

module.exports = { ROOT, DAILY_START, pacificToday, dayNo, rotateMode, hash, clean, tagify, prettyDate };
