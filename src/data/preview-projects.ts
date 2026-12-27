export type { FeaturedProject } from './featured-projects';
import { FEATURED_PROJECTS, FEATURED_BY_SLUG } from './featured-projects';
export type PreviewProject = import('./featured-projects').FeaturedProject;
export const PREVIEW_PROJECTS = FEATURED_PROJECTS;
export const PREVIEW_BY_SLUG = FEATURED_BY_SLUG;
