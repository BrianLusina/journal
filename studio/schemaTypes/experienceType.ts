import {defineField, defineType} from 'sanity'

// packages/cms reads these fields through schema.json; run `bun run schema:extract` after any
// change here.
export const experienceType = defineType({
  name: 'experience',
  title: 'Experience',
  type: 'document',
  fields: [
    defineField({
      name: 'kind',
      type: 'string',
      options: {list: ['role', 'education', 'certification']},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'title',
      type: 'string',
      description: 'The role, qualification or certificate',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'organisation',
      type: 'string',
      description: 'Company, institution or issuer',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'start',
      type: 'date',
      description: 'The issue date for a certificate',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'end',
      type: 'date',
      description: 'Empty means current, or no expiry',
    }),
    defineField({name: 'location', type: 'string'}),
    defineField({name: 'summary', type: 'text'}),
    defineField({name: 'highlights', type: 'array', of: [{type: 'string'}]}),
    defineField({
      name: 'stack',
      type: 'array',
      of: [{type: 'string'}],
      validation: (rule) => rule.unique(),
    }),
    defineField({
      name: 'url',
      type: 'url',
      validation: (rule) => rule.uri({scheme: ['https']}),
    }),
  ],
  preview: {select: {title: 'title', subtitle: 'organisation'}},
})
