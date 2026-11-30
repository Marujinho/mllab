import type { Plugin } from 'vite';
import { apiProvider } from './tutor/api-provider';
import { cliProvider } from './tutor/cli-provider';
import { fakeProvider } from './tutor/fake-provider';
import type { TutorProvider } from './tutor/provider';
import { createTutorHandler } from './tutor/routes';

export const DEFAULT_TUTOR_MODEL = 'claude-opus-5-5';

/**
 * Os provedores do tutor: a assinatura pelo `claude` instalado, depois a ANTHROPIC_API_KEY do
 * ambiente. MLLAB_TUTOR_FAKE=1 troca os dois por respostas roteirizadas (sem rede, sem custo).
 */
export function tutorProviders(env: NodeJS.ProcessEnv = process.env): TutorProvider[] {
  if (env.MLLAB_TUTOR_FAKE === '1') return [fakeProvider('subscription'), fakeProvider('api')];
  return [cliProvider({ env }), apiProvider({ env })];
}

/** Serve /__mllab/tutor/* nos servidores de dev e de preview. O build estático não tem tutor. */
export function tutorPlugin(env: NodeJS.ProcessEnv = process.env): Plugin {
  const model = env.MLLAB_TUTOR_MODEL ?? DEFAULT_TUTOR_MODEL;
  const middleware = (port: () => number) => {
    const handler = createTutorHandler({ providers: tutorProviders(env), model, port });
    return (req: Parameters<typeof handler>[0], res: Parameters<typeof handler>[1], next: Parameters<typeof handler>[2]) => {
      void handler(req, res, next);
    };
  };
  return {
    name: 'mllab-tutor',
    configureServer(server) {
      server.middlewares.use(middleware(() => server.config.server.port));
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware(() => server.config.preview.port));
    },
  };
}
