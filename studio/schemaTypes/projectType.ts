import {defineField, defineType} from 'sanity'

// The fields mirror a .portfolio.md's frontmatter (packages/cms/src/projects/portfolio.schema.json),
// so a project written here is validated by the same rules. packages/cms reads them through
// schema.json; run `bun run schema:extract` after any change here.
const altField = defineField({
  name: 'alt',
  title: 'Alternative text',
  type: 'string',
})

const httpsUrl = (name: string) =>
  defineField({
    name,
    type: 'url',
    validation: (rule) => rule.uri({scheme: ['https']}),
  })

export const projectType = defineType({
  name: 'project',
  title: 'Project',
  type: 'document',
  fields: [
    defineField({name: 'title', type: 'string', validation: (rule) => rule.required()}),
    defineField({
      name: 'slug',
      type: 'slug',
      options: {source: 'title'},
      validation: (rule) => rule.required(),
    }),
    defineField({name: 'tagline', type: 'string', validation: (rule) => rule.required()}),
    defineField({name: 'summary', type: 'text', validation: (rule) => rule.required()}),
    defineField({
      name: 'kind',
      type: 'string',
      options: {list: ['oss', 'work', 'library', 'tool', 'mobile', 'web']},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'status',
      type: 'string',
      options: {list: ['live', 'maintained', 'archived', 'wip']},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'stack',
      type: 'array',
      of: [{type: 'string'}],
      validation: (rule) => rule.required().min(1).unique(),
    }),
    defineField({
      name: 'year',
      type: 'number',
      validation: (rule) => rule.required().integer().min(1990).max(2100),
    }),
    defineField({name: 'lastReviewed', type: 'date', validation: (rule) => rule.required()}),
    defineField({name: 'featured', type: 'boolean', initialValue: false}),
    defineField({name: 'order', type: 'number', validation: (rule) => rule.integer()}),
    defineField({name: 'links', type: 'object', fields: [httpsUrl('live'), httpsUrl('docs')]}),
    defineField({name: 'cover', type: 'image', options: {hotspot: true}, fields: [altField]}),
    defineField({
      name: 'body',
      type: 'array',
      of: [{type: 'block'}, {type: 'image', fields: [altField]}, {type: 'code'}],
    }),
  ],
  preview: {select: {title: 'title', subtitle: 'tagline'}},
})
