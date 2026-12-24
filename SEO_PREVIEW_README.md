# SEO preview build

The workflow runs on the isolated `seo-pages-preview` branch. It does not publish to the live site and does not change Supabase data.

## Configuration

The workflow reads the existing public Supabase URL and publishable key from `index.html`. These are the same public client settings used by the site; no service-role key or private credential is used.

## Run the preview

1. Open **Actions** in the repository.
2. Select **SEO pages preview**.
3. Choose **Run workflow** and select branch `seo-pages-preview`.
4. After the run completes, download the `ryadom-seo-preview` artifact.

The archive contains generated HTML files and `sitemap-preview.xml`. These are preview files only. Do not submit the preview sitemap to search engines until hosting paths and canonical URLs have been verified on the live domain.
