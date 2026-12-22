// The post models live in @journal/cms. These aliases keep them global in the blog, as they were
// before the package existed, so code under src/ uses them without an import. No top-level import or
// export here: that would turn this file into a module and the names would stop being global.

declare type CMSSource = import('@journal/cms').CMSSource;
declare type UnifiedAuthor = import('@journal/cms').UnifiedAuthor;
declare type UnifiedAsset = import('@journal/cms').UnifiedAsset;
declare type UnifiedPost = import('@journal/cms').UnifiedPost;
declare type CMSPostFilter = import('@journal/cms').CMSPostFilter;
declare type CMSPaginationOptions = import('@journal/cms').CMSPaginationOptions;
declare type PaginatedUnifiedPosts = import('@journal/cms').PaginatedUnifiedPosts;
declare type CMSPageRequest = import('@journal/cms').CMSPageRequest;
declare type CMSPage = import('@journal/cms').CMSPage;
