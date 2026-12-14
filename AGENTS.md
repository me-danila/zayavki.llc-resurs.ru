# Инструкции для Codex

## Проект

- Приложение ООО «Ресурс»: React + TypeScript на Vite, API на Express/Bun.
- Основной запуск обслуживает API и собранный фронтенд через `server/index.ts`.
- `src/` содержит интерфейс, `server/` — API, авторизацию и работу с базой.

## Команды

- `bun run dev` — API и приложение с перезапуском при изменениях.
- `bun run dev:vite` — Vite HMR на `:5173`; API и `/repair` проксируются на `:3005`.
- `bun run build` — собрать фронтенд в `dist/`.
- `bun run lint` — ESLint.

## Правила

- Сохраняй текущие React, TypeScript, Bun и Vite подходы проекта.
- Не коммить `.env`, локальные настройки и данные базы.
- Для изменений схемы или поведения API учитывай совместимость фронтенда в `src/lib/gsmApi.ts` и типы в `src/lib/gsmTypes.ts`.
