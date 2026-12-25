import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { page, userEvent } from 'vitest/browser';
import { routes } from '../../../app.routes';

const HTML = `<!doctype html><html><head><style>p{margin:0}</style></head><body>
<main><h1 class="title">How imports work</h1><p class="lead">The first paragraph.</p></main>
</body></html>`;

const type = () => page.getByRole('combobox', { name: 'Type' });
const source = () => page.getByRole('textbox', { name: 'Source text' });
const output = () => page.getByRole('textbox', { name: 'Output text' });
const button = (name: string) => page.getByRole('button', { name, exact: true });

describe('StripperToolPage', () => {
  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    const harness = await RouterTestingHarness.create('/tools/stripper');
    await harness.fixture.whenStable();
  });

  it('starts empty and cleans the sample', async () => {
    await expect.element(button('Copy')).toBeDisabled();
    expect(page.getByRole('group', { name: 'Shorten' }).query()).toBeNull();
    await userEvent.click(button('Try a sample page'));
    await expect.element(type()).toHaveTextContent('Auto: HTML');
    await expect.element(output()).toHaveValue(expect.stringContaining('# Fluffy pancakes'));
    await expect.element(output()).toHaveValue(expect.stringContaining('<redacted:email>'));
    await expect.element(page.getByText('1 secret hidden')).toBeInTheDocument();
    // The demo's Markdown is not remembered: a pasted page still comes back as HTML.
    await userEvent.fill(source(), HTML);
    await expect.element(output()).toHaveValue(expect.stringContaining('<h1'));
  });

  it('turns HTML into Markdown and remembers the choice, not the text', async () => {
    await userEvent.fill(source(), HTML);
    await expect.element(type()).toHaveTextContent('Auto: HTML');
    await userEvent.click(button('Markdown'));
    await expect.element(output()).toHaveValue(expect.stringContaining('# How imports work'));
    const stored = JSON.stringify({ ...localStorage });
    expect(stored).toContain('markdown');
    expect(stored).not.toContain('imports');
  });

  it('says when the chosen type does not fit, and fixes it', async () => {
    await userEvent.fill(source(), HTML);
    await userEvent.click(type());
    await userEvent.click(page.getByRole('option', { name: 'JSON', exact: true }));
    await expect.element(page.getByText('This looks like HTML, not JSON.')).toBeInTheDocument();
    await expect.element(button('Copy')).toBeDisabled();
    await userEvent.click(button('Use HTML'));
    await expect.element(output()).toHaveValue(expect.stringContaining('How imports work'));
    await expect.element(type()).toHaveTextContent('Auto: HTML');
  });

  it('counts fine-tune changes and resets them', async () => {
    await userEvent.fill(source(), HTML);
    await userEvent.click(page.getByText('Fine-tune'));
    await userEvent.fill(page.getByLabelText('Always keep text containing'), 'lead,title');
    await expect.element(page.getByText('(1 changed)')).toBeInTheDocument();
    await userEvent.click(button('Reset fine-tune'));
    await expect.element(page.getByLabelText('Always keep text containing')).toHaveValue('');
    expect(page.getByText('changed)').query()).toBeNull();
  });
});
