import {defineField, defineType} from 'sanity'

// packages/cms reads these fields through schema.json; run `bun run schema:extract` after any
// change here.
export const profileType = defineType({
  name: 'profile',
  title: 'Profile',
  type: 'document',
  fields: [
    defineField({name: 'name', type: 'string', validation: (rule) => rule.required()}),
    defineField({name: 'headline', type: 'string', validation: (rule) => rule.required()}),
    defineField({name: 'shortBio', type: 'text', validation: (rule) => rule.required()}),
    defineField({
      name: 'avatar',
      type: 'image',
      options: {hotspot: true},
      fields: [defineField({name: 'alt', title: 'Alternative text', type: 'string'})],
    }),
    defineField({name: 'location', type: 'string'}),
    defineField({name: 'availability', type: 'string'}),
    defineField({
      name: 'contactEmail',
      type: 'string',
      validation: (rule) => rule.email(),
    }),
    defineField({
      name: 'workingWith',
      type: 'array',
      of: [{type: 'string'}],
      validation: (rule) => rule.unique(),
    }),
    defineField({
      name: 'socialLinks',
      type: 'array',
      of: [
        {
          type: 'object',
          fields: [
            defineField({name: 'label', type: 'string', validation: (rule) => rule.required()}),
            defineField({
              name: 'url',
              type: 'url',
              validation: (rule) => rule.required().uri({scheme: ['https']}),
            }),
          ],
          preview: {select: {title: 'label', subtitle: 'url'}},
        },
      ],
    }),
  ],
  preview: {select: {title: 'name'}},
})
