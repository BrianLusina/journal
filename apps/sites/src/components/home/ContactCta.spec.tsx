// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { ContactCta } from './ContactCta';

describe('ContactCta', () => {
  it('links to the contact page', () => {
    render(<ContactCta href="https://home.example.com/contact" />);

    expect(screen.getByRole('heading', { level: 2, name: 'Get in touch' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Contact me' })).toHaveAttribute('href', 'https://home.example.com/contact');
  });
});
