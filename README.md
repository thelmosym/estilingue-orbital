# Estilingue Orbital

Jogo animado de quebra-cabeça com estilingue orbital em **HTML5 Canvas** com 6 fases criadas manualmente, física gravitacional RK4, prévia de trajetória curva em tempo real, rastros de partículas, classificação por estrelas (1 a 3 ★), placar público no **Cloud Firestore** e **Login com Google** via Firebase Auth.

- **Jogue ao vivo:** https://sym-estilingue-orbital.cloud.run

## Recursos

- **6 fases criadas manualmente** (`src/levels.js`):
  1. *Órbita Inaugural*
  2. *Estilingue Binário*
  3. *Cinturão à Deriva*
  4. *Poço Singular*
  5. *Dança de Três Corpos*
  6. *Farol do Abismo*
- **Física orbital RK4 & Prévia de Trajetória Curva** (`src/physics.js`): arraste a partir da sonda para mirar ao redor de planetas brilhantes, poços gravitacionais e asteroides à deriva até o farol de destino.
- **Visitantes + Placar Público + Login com Google** (`src/firebase.js`, `firestore.rules`): visitantes jogam imediatamente e consultam o placar público por fase e geral sem login; jogadores autenticados com o Google salvam automaticamente sua melhor pontuação por fase (apenas nome de exibição, pontuação e estrelas — sem armazenar endereços de e-mail).

## Executar localmente

```bash
npm install
npm run build
npm start
```

O servidor Express inicia em `http://localhost:8080` (ou na porta definida em `PORT`).
