import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Segurança do site publicado (o GitHub Pages não manda cabeçalhos, então vai por <meta>):
// só carrega código do próprio site e só conversa com o Supabase deste projeto e a BrasilAPI.
// Fica fora do modo de desenvolvimento (o Vite usa scripts e conexões próprias ali).
function csp(supabaseUrl: string): Plugin {
  const sb = /^https:\/\/([a-z0-9.-]+)/i.exec(supabaseUrl)?.[1] ?? '';
  const api = sb ? ` https://${sb} wss://${sb}` : '';
  const policy = [
    "default-src 'self'",
    // 'unsafe-hashes' + hash de "return;": o React testa o suporte a eventos criando um atributo oninput com esse texto exato
    "script-src 'self' 'unsafe-hashes' 'sha256-i+qr4lq34KgNHiW62lWi9aInEBwiEOrfCzaNPCvkqD8='",
    "style-src 'self' 'unsafe-inline'", // o Ionic aplica estilos em linha
    `img-src 'self' data: blob:${sb ? ` https://${sb}` : ''}`,
    `connect-src 'self' data:${api} https://brasilapi.com.br`, // data: = ícones do Ionic
    "worker-src 'self' blob:", // leitor de QR roda num worker criado em blob:
    "media-src 'self' blob:",
    "font-src 'self' data:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
  return {
    name: 'familia-csp',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' },
      { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
    ],
  };
}

export default defineConfig(({ command, mode }) => ({
  // no GitHub Pages o app fica em /familia-app/; as rotas precisam ficar dentro dele
  base: command === 'build' ? '/familia-app/' : '/',
  build: { target: 'es2022' },
  plugins: [
    react(),
    csp(loadEnv(mode, '.', 'VITE_').VITE_SUPABASE_URL ?? ''), // loadEnv também lê as variáveis do Actions
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'Família',
        short_name: 'Família',
        lang: 'pt-BR',
        description: 'Tarefas, gastos, compras e agenda da família num só lugar.',
        display: 'standalone',
        start_url: '/familia-app/',
        scope: '/familia-app/',
        id: '/familia-app/',
        background_color: '#0C1E44',
        theme_color: '#0C1E44',
        // segurar o ícone no Android mostra estes atalhos (o app já entende ?abrir=)
        shortcuts: [
          { name: 'Novo gasto', short_name: 'Gasto', url: '/familia-app/?abrir=gasto', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Nova compra', short_name: 'Compra', url: '/familia-app/?abrir=compra', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Nova tarefa', short_name: 'Tarefa', url: '/familia-app/?abrir=tarefa', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] },
        ],
        // capturas para a janela de instalação do Android (geradas no modo teste, sem dados da família)
        screenshots: [
          { src: 'shots/inicio.png', sizes: '390x844', type: 'image/png', form_factor: 'narrow', label: 'Início' },
          { src: 'shots/tarefas.png', sizes: '390x844', type: 'image/png', form_factor: 'narrow', label: 'Tarefas' },
          { src: 'shots/gastos.png', sizes: '390x844', type: 'image/png', form_factor: 'narrow', label: 'Gastos' },
        ],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { importScripts: ['push-sw.js'], globPatterns: ['**/*.{js,css,html,svg,png,webp}'], globIgnores: ['shots/**'], maximumFileSizeToCacheInBytes: 4_000_000 },
    }),
  ],
}));
