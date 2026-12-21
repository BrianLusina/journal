import {defineField, defineType} from 'sanity'

// packages/cms reads these fields through schema.json; run `bun run schema:extract` after any
// change here.
export const siteSettingsType = defineType({
  name: 'siteSettings',
  title: 'Site settings',
  type: 'document',
  fields: [
    defineField({
      name: 'site',
      type: 'string',
      options: {list: ['home', 'folio']},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'featuredPosts',
      type: 'number',
      initialValue: 5,
      validation: (rule) => rule.integer().min(0).max(12),
    }),
    defineField({
      name: 'featuredProjects',
      type: 'number',
      initialValue: 6,
      validation: (rule) => rule.integer().min(0).max(12),
    }),
    defineField({
      name: 'hero',
      type: 'object',
      fields: [
        defineField({name: 'headline', type: 'string'}),
        defineField({name: 'intro', type: 'text'}),
      ],
    }),
    defineField({
      name: 'nav',
      type: 'array',
      of: [
        {
          type: 'object',
          fields: [
            defineField({
              name: 'site',
              type: 'string',
              options: {list: ['home', 'folio', 'blog']},
              validation: (rule) => rule.required(),
            }),
            defineField({name: 'label', type: 'string', validation: (rule) => rule.required()}),
          ],
          preview: {select: {title: 'label', subtitle: 'site'}},
        },
      ],
    }),
    defineField({
      name: 'description',
      type: 'text',
      description: 'The default SEO description',
    }),
    defineField({
      name: 'shareImage',
      type: 'image',
      description: 'Unread until P13',
      fields: [defineField({name: 'alt', title: 'Alternative text', type: 'string'})],
    }),
  ],
  preview: {select: {title: 'site'}},
})
