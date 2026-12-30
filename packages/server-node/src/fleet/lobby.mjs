import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALLOWED_LOBBY_TIERS } from './registry.mjs';

const BUNDLED_GUIDE_PDF_PATH = fileURLToPath(new URL('../../assets/onboarding-guide.pdf', import.meta.url));
const ALLOWED_TIER_SET = new Set(ALLOWED_LOBBY_TIERS);

function isReadableFile(filePath) {
  if (!filePath) return false;
  try {
    return existsSync(filePath) && statSync(filePath).isFile();
  } catch {
    return false;
  }
}

export function selectLobbyTiers(enrichedCars = []) {
  const byTier = new Map();

  for (const car of enrichedCars || []) {
    if (!car || car.status !== 'active' || car.lobbyEnabled !== true) continue;
    const tier = Number(car.lobbyTier);
    if (!Number.isInteger(tier) || !ALLOWED_TIER_SET.has(tier)) continue;
    let list = byTier.get(tier);
    if (!list) {
      list = [];
      byTier.set(tier, list);
    }
    list.push(car);
  }

  const sortedTiers = Array.from(byTier.keys()).sort((a, b) => a - b);
  const cards = [];

  for (const tier of sortedTiers) {
    const group = byTier.get(tier);
    const openCandidates = [];

    for (const car of group) {
      const occupiedSeats = Math.min(tier, Math.max(0, Number(car.summary?.activeRiderCount) || 0));
      const availableSeats = Math.max(0, tier - occupiedSeats);
      if (availableSeats > 0) {
        openCandidates.push({ car, occupiedSeats, availableSeats });
      }
    }

    if (openCandidates.length > 0) {
      openCandidates.sort((a, b) => {
        if (b.occupiedSeats !== a.occupiedSeats) return b.occupiedSeats - a.occupiedSeats;
        const createdDiff = (Number(a.car.createdAt) || 0) - (Number(b.car.createdAt) || 0);
        if (createdDiff !== 0) return createdDiff;
        return String(a.car.id || '').localeCompare(String(b.car.id || ''));
      });
      const picked = openCandidates[0];
      cards.push({
        tier,
        tierName: `${tier}人车`,
        label: String(picked.car.lobbyLabel || '').trim() || '美区',
        price: String(picked.car.lobbyPrice || '').trim(),
        totalSeats: tier,
        occupiedSeats: picked.occupiedSeats,
        availableSeats: picked.availableSeats,
        status: 'open',
      });
    } else {
      const sortedFull = group.slice().sort((a, b) => {
        const updatedDiff = (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0);
        if (updatedDiff !== 0) return updatedDiff;
        const createdDiff = (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
        if (createdDiff !== 0) return createdDiff;
        return String(a.id || '').localeCompare(String(b.id || ''));
      });
      const ref = sortedFull[0];
      cards.push({
        tier,
        tierName: `${tier}人车`,
        label: String(ref.lobbyLabel || '').trim() || '美区',
        price: String(ref.lobbyPrice || '').trim(),
        totalSeats: tier,
        occupiedSeats: tier,
        availableSeats: 0,
        status: 'full',
      });
    }
  }

  return cards;
}

export function resolveGuidePdfPath({ fleetDataDir = '', guidePdfPath = '' } = {}) {
  const explicit = String(guidePdfPath || '').trim();
  if (explicit && isReadableFile(explicit)) return explicit;

  const dataDir = String(fleetDataDir || '').trim();
  if (dataDir && dataDir !== ':memory:') {
    const dataGuide = join(dataDir, 'onboarding-guide.pdf');
    if (isReadableFile(dataGuide)) return dataGuide;
  }

  if (isReadableFile(BUNDLED_GUIDE_PDF_PATH)) return BUNDLED_GUIDE_PDF_PATH;
  return '';
}
