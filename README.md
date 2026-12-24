# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

## Заказ СИЗ · /siz

Локальный деморежим использует логин `siz` и пароль `siz-demo`. Excel формируется по шаблону,
сообщения в MAX отключены. Номер вводится вручную целиком, например `СП01`.
В production без настройки раздел закрыт. Явное значение `SIZ_MODE=demo` открывает демо.

Для проверки с данными «Табеля» задайте `SIZ_MODE=preview`, отдельные `SIZ_USERNAME`,
`SIZ_PASSWORD` (от 8 символов) и `SIZ_INITIATOR`. Подпись инициатора используется в Excel и сводке.
Для имени рядом с датой задайте `SIZ_DISPLAY_NAME`.
В этом режиме отправка в MAX отключена.

Для рабочей отправки задайте `SIZ_MODE=live`, отдельные `SIZ_USERNAME` и `SIZ_PASSWORD`
(от 8 символов), должность и ФИО инициатора в `SIZ_INITIATOR`, числовой ID личного
получателя в `SIZ_MAX_USER_ID`. Сотрудник должен начать диалог с ботом MAX.
Группа и бот общие с обычными заявками (`MAX_CHAT_ID`, `MAX_TOKEN`).
Сессия СИЗ действует 12 часов или до перезапуска API и не даёт прав ГСМ.

Справочник в рабочем режиме загружается с сервера `tabel.llc-resurs.ru`.
На стороне «Заявок» задайте `TABEL_URL=https://tabel.llc-resurs.ru`.
В обоих приложениях задайте один случайный секрет `SIZ_INTEGRATION_TOKEN`
(от 32 символов). Сервисный доступ предназначен только для чтения справочника СИЗ.
Храните секрет только в окружении серверов. Учётка сотрудника в «Табеле» не нужна.
Сначала разверните API «Табеля», затем включайте рабочий режим СИЗ.

Запрос `GET /api/integrations/siz` возвращает активные участки и всех действующих сотрудников.
Участок заказа выбирается независимо от участка сотрудника. Сервер обновляет справочники
при открытии формы и перед отправкой. ФИО и должность в Excel
берутся из последнего ответа. При недоступности «Табеля» отправка блокируется.
Демо работает автономно. Справочник ГСМ не меняется.

Скачайте Excel до обновления страницы. Если MAX подтвердил отправку только одному
адресату, отправьте второму скачанный файл вручную, чтобы избежать дублей.
