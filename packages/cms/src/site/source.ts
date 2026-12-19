import { querySanity } from '../sanity/client';
import { toExperience, toProfile, toSiteSettings } from './map';
import {
  EXPERIENCE_PROJECTION,
  PROFILE_PROJECTION,
  SITE_SETTINGS_PROJECTION,
  type SanityExperience,
  type SanityProfile,
  type SanitySiteSettings,
} from './projection';
import type { ExperienceEntry, Profile, SiteKey, SiteSettings } from './types';

const PROFILE_QUERY = `*[_type == "profile"] | order(_updatedAt desc)[0]${PROFILE_PROJECTION}`;
const EXPERIENCE_QUERY = `*[_type == "experience"] | order(start desc)${EXPERIENCE_PROJECTION}`;
const SETTINGS_QUERY = `*[_type == "siteSettings" && site == $site][0]${SITE_SETTINGS_PROJECTION}`;

/** The newest profile document, or null when there is none or it lacks a name or headline. */
export async function getProfile(): Promise<Profile | null> {
  return toProfile(await querySanity<SanityProfile | null>(PROFILE_QUERY, {}));
}

/** Roles, education and certifications, newest `start` first. */
export async function getExperience(): Promise<ExperienceEntry[]> {
  const docs = await querySanity<SanityExperience[] | null>(EXPERIENCE_QUERY, {});
  return toExperience(docs ?? []);
}

export async function getSiteSettings(site: SiteKey): Promise<SiteSettings> {
  return toSiteSettings(await querySanity<SanitySiteSettings | null>(SETTINGS_QUERY, { site }));
}
