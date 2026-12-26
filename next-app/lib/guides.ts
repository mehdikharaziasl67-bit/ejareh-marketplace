import { getPublicCmsPayload } from '@shared/db/cmsRepo.ts';
import { RENTAL_GUIDES, type RentalGuideArticle } from '@shared/constants/guides.ts';

/**
 * Published guides from the CMS, falling back to the static bundled guides
 * when the database is unreachable (or has none published yet).
 */
export async function loadPublishedGuides(): Promise<RentalGuideArticle[]> {
  try {
    const cms = await getPublicCmsPayload();
    if (cms.guides.length > 0) return cms.guides as RentalGuideArticle[];
  } catch {
    // fall through to static guides
  }
  return RENTAL_GUIDES;
}
