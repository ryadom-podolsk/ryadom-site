# SEO preview build

This workflow is isolated on branch `seo-pages-preview`. It does not publish to the live site and does not change Supabase data.

## Required GitHub Actions secrets

In the repository, open **Settings → Secrets and variables → Actions** and add:

- `SUPABASE_URL`: the project's Supabase URL.
- `SUPABASE_PUBLISHABLE_KEY`: the project's publishable/anon key.

Do not put either value in source files or commit them.

## Run the preview

1. Open **Actions** in the repository.
2. Select **SEO pages preview**.
3. Choose **Run workflow** and select branch `seo-pages-preview`.
4. After the run completes, download the `ryadom-seo-preview` artifact.

The archive contains generated HTML files and `sitemap-preview.xml`. These are preview files only. Do not submit the preview sitemap to search engines until hosting paths and canonical URLs have been verified on the live domain.
