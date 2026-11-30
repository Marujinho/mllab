import type { ComponentType } from 'react';

export interface QuizQuestion {
  q: string;
  options: string[];
  answer: number;
  why: string;
}

export interface Challenge {
  prompt: string;
  starter: string;
  /** Rodado depois do código do aluno, no mesmo namespace; passa se nada levantar erro. */
  test: string;
  /** Uma resposta que passa no teste; só o pnpm check:python usa, para provar que o desafio tem solução. */
  solution?: string;
}

export interface LessonDef {
  id: string;
  title: string;
  summary: string;
  minutes: number;
  /** Títulos dos passos; a checagem entra sozinha como último passo. */
  steps: string[];
  quiz: QuizQuestion[];
  /** O código Python de cada passo, na mesma ordem de steps. */
  python: string[];
  challenge: Challenge;
  Body: ComponentType<{ step: number }>;
}

export interface ModuleDef {
  id: string;
  title: string;
  lessons: LessonDef[];
  /** Módulo ainda não escrito: aparece na trilha como "em breve". */
  soon?: string[];
}
