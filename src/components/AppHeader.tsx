import React from 'react';

interface AppHeaderProps {
  title: string;
  children?: React.ReactNode;
  name?: string;
}

const today = () =>
  new Date().toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

export const AppHeader: React.FC<AppHeaderProps> = ({ title, children, name }) => (
  <header className="mb-4 flex items-center gap-2 sm:gap-4">
    <a href="/">
      <img src="/logo.svg" alt="Ресурс" className="h-7 sm:h-8" />
    </a>
    <div className="ml-auto min-w-0 text-right">
      <h1 className="text-base sm:text-xl font-bold text-gray-900 uppercase">{title}</h1>
      <div className="flex flex-col items-end text-xs sm:flex-row sm:items-center sm:justify-end sm:gap-3 sm:text-sm">
        {name && <span className="font-medium text-gray-700">{name}</span>}
        <span className="whitespace-nowrap text-gray-500">{today()}</span>
      </div>
    </div>
    {children}
  </header>
);
