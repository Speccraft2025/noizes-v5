import { packageAssetErrors } from './release.js';
import { editionErrors } from '#lib/utils/project.js';

export function studioIssueMessage(issue) {
  if (typeof issue === 'string' && issue.trim()) return issue;
  if (typeof issue?.message === 'string' && issue.message.trim()) return issue.message;
  return 'This requirement needs attention before the package can be compiled.';
}

export function studioIssueLocation(issue) {
  const path = typeof issue?.path === 'string' ? issue.path : '';
  const code = typeof issue?.code === 'string' ? issue.code : '';

  if (code.startsWith('journey_') || path.startsWith('journey.')) return 'Experience · Customize';
  if (path.startsWith('rights.')) return 'Rights & export · Rights & credits';
  if (path.startsWith('edition.')) {
    return /edition_name/i.test(path) ? 'Edition · Edition identity' : 'Edition · Supply & pricing';
  }
  if (path.startsWith('release.')) {
    if (/(label|genre|country|location|language)/i.test(path)) return 'Identity · Label, genres & location';
    if (/(date|year|season|announcement)/i.test(path)) return 'Identity · Dates & release context';
    return 'Identity · Release & artists';
  }
  if (path === 'tracks' || path.startsWith('tracks[')) {
    return /artwork|image/i.test(path) ? 'Assets · Artwork' : 'Assets · Audio';
  }
  if (/^(audio_assets|audio_versions)/.test(path)) return 'Assets · Audio';
  if (/^(release_assets|track_assets)/.test(path)) return 'Assets · Artwork';
  if (path.startsWith('extras.')) return 'Extras · Supplementary';
  return '';
}

export function resolveStudioBlockingIssues({ validation, edition, year, project } = {}) {
  return [
    ...(validation?.errors ?? []),
    ...editionErrors(edition ?? {}).map((message) => ({
      code: 'edition_requirement_missing',
      path: /edition name/i.test(message) ? 'edition.edition_name' : 'edition.supply',
      message,
    })),
    ...(!year ? [{ code: 'release_year_missing', path: 'release.year', message: 'Year is required.' }] : []),
    ...packageAssetErrors(project).map((message) => ({
      code: 'package_asset_missing',
      path: /main cover/i.test(message) ? 'release_assets[main_cover].file' : 'audio_assets[primary_master].file',
      message,
    })),
  ];
}
