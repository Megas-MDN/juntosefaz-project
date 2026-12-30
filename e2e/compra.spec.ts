import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';

// Exige a aplicação no ar com PAYMENT_PROVIDER=fake.
async function login(page: Page, email: string, password: string) {
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(password);
}
async function expectNoOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

test('cliente compra pelo celular e o admin confirma', async ({ page, browser }, info) => {
  const shot = async (p: Page, name: string) => void (await p.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true }));
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
  await expectNoOverflow(page);
  await shot(page, 'catalogo-celular');

  await page.getByLabel('Buscar por título ou autor').fill('casmurro');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.getByRole('button', { name: 'Adicionar Dom Casmurro ao carrinho' }).click();
  await page.getByRole('link', { name: /Carrinho/ }).click();
  await page.reload();
  await page.getByLabel('Quantidade de Dom Casmurro').selectOption('2');
  await page.getByRole('link', { name: 'Entrar para finalizar' }).click();
  await page.getByRole('button', { name: 'Criar uma conta' }).click();
  await login(page, `e2e-${randomUUID()}@teste.com`, 'senha-do-teste-e2e');
  await page.getByRole('button', { name: 'Criar conta' }).click();

  await page.getByRole('button', { name: 'Finalizar pedido' }).dblclick();
  await expect(page).toHaveURL(/\/pedidos\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').at(-1)!;
  await page.getByRole('button', { name: 'Pagar com Pix' }).click();
  await expect(page.getByLabel('Código Pix de teste')).toHaveValue(/NAO_PAGAVEL/);
  await expectNoOverflow(page);
  await shot(page, 'pix-celular');

  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await admin.goto(`/entrar?next=/admin/pedidos/${id}`);
  await login(admin, process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!);
  await admin.getByRole('button', { name: 'Entrar', exact: true }).click();
  await admin.getByRole('button', { name: 'Simular aprovação' }).click();
  await expect(admin.getByText('Pagamento aprovado no gateway')).toBeVisible();
  await shot(admin, 'admin-pedido');
  await adminContext.close();

  // A página do cliente atualiza sozinha.
  await expect(page.getByText('Pagamento confirmado')).toBeVisible({ timeout: 10_000 });
  await page.getByRole('link', { name: 'Meus pedidos' }).click();
  await expect(page.getByRole('link', { name: /Pedido [0-9a-f]{8}/ })).toHaveCount(1);
});

test('avaliador percorre todo o fluxo só com cliques', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Adicionar Iracema ao carrinho' }).click();
  await page.getByRole('link', { name: /Carrinho/ }).click();
  await page.getByRole('link', { name: 'Entrar para finalizar' }).click();
  await page.getByRole('button', { name: 'Entrar como cliente' }).click();
  await page.getByRole('button', { name: 'Finalizar pedido' }).click();
  await page.getByRole('button', { name: 'Pagar com Pix' }).click();
  await page.getByRole('button', { name: 'Continuar como admin' }).click();
  await page.getByRole('button', { name: 'Simular aprovação' }).click();
  await expect(page.getByText('Pagamento aprovado no gateway')).toBeVisible();
  await page.getByRole('button', { name: 'Ver como cliente' }).click();
  await expect(page.getByText('Pagamento confirmado')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Admin: pedidos' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Sair' }).click();
  await page.getByRole('link', { name: 'Entrar' }).click();
  await page.screenshot({ path: test.info().outputPath('login.png') });
  await page.getByRole('button', { name: 'Entrar como admin' }).click();
  await expect(page.getByRole('heading', { name: 'Todos os pedidos' })).toBeVisible();
});

/** Chega ao elemento só com Tab e confere que o foco está visível. */
async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((el) => el === document.activeElement)) {
      expect(await target.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
      return;
    }
  }
  throw new Error(`Não alcançável pelo teclado: ${target}`);
}

test('compra completa em 375 px usando só o teclado', async ({ page }) => {
  const press = async (target: Locator) => {
    await tabTo(page, target);
    await page.keyboard.press('Enter');
  };
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto('/');
  await tabTo(page, page.getByRole('link', { name: 'Pular para o conteúdo' }));
  await page.keyboard.press('Enter');
  await tabTo(page, page.getByLabel('Buscar por título ou autor'));
  await page.keyboard.type('senhora');
  await page.keyboard.press('Enter');
  await press(page.getByRole('button', { name: 'Adicionar Senhora ao carrinho' }));
  await press(page.getByRole('link', { name: /Carrinho/ }));
  await tabTo(page, page.getByLabel('Quantidade de Senhora'));
  await page.keyboard.press('ArrowDown');
  await expect(page.getByLabel('Quantidade de Senhora')).toHaveValue('2');
  await press(page.getByRole('link', { name: 'Entrar para finalizar' }));
  await tabTo(page, page.getByLabel('E-mail'));
  await page.keyboard.type('cliente@estante.test');
  await tabTo(page, page.getByLabel('Senha'));
  await page.keyboard.type('demo-cliente-2026');
  await page.keyboard.press('Enter');
  await press(page.getByRole('button', { name: 'Finalizar pedido' }));
  await press(page.getByRole('button', { name: 'Pagar com Pix' }));
  await expectNoOverflow(page);
  await press(page.getByRole('button', { name: 'Continuar como admin' }));
  await press(page.getByRole('button', { name: 'Simular aprovação' }));
  await press(page.getByRole('button', { name: 'Ver como cliente' }));
  await expect(page.getByText('Pagamento confirmado')).toBeVisible();
  await expectNoOverflow(page);
});

test('admin cadastra livro pelo teclado', async ({ page }) => {
  await page.goto('/entrar?next=/admin/livros');
  await login(page, process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!);
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Novo livro' }).focus();
  await page.keyboard.press('Enter');
  const title = `ZZ E2E ${randomUUID().slice(0, 8)}`;
  await expect(page.getByLabel('Título')).toBeFocused();
  await page.keyboard.type(title);
  await page.keyboard.press('Tab');
  await page.keyboard.type('Autora de teste');
  await page.keyboard.press('Tab');
  await page.keyboard.type('19.90');
  // Oculto, para não aparecer no catálogo local.
  await page.getByLabel('Visível no catálogo').focus();
  await page.keyboard.press('Space');
  const saved = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/admin/books'));
  await page.getByRole('button', { name: 'Salvar' }).press('Enter');
  const response = await saved;
  expect(response.status()).toBe(201);
  expect(await response.json()).toMatchObject({ title, priceCents: 1990, active: false });
});
