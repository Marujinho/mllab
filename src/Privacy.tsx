/**
 * Aviso de privacidade da conta (PRD login FR-11; LGPD arts. 7, 9, 14, 16, 18, 33 e 48).
 * O contato vem de VITE_PRIVACY_CONTACT no build; sem ele, aponta para o repositório.
 */
const contact = (import.meta.env.VITE_PRIVACY_CONTACT as string | undefined)?.trim();

export function Privacy() {
  return (
    <section className="page privacy" aria-labelledby="privacy-title">
      <h2 id="privacy-title">Privacidade</h2>
      <p className="muted">
        Vale para quem entra com a conta Google. Sem entrar, nada sai do seu navegador.
      </p>

      <h3>O que guardamos</h3>
      <ul>
        <li>Seu nome e e-mail, e o identificador da sua conta Google.</li>
        <li>
          A sessão de login: um cookie e o registro dela no servidor, com data de validade. Sem IP e
          sem dados do navegador.
        </li>
        <li>Seu progresso: os passos vistos, as aulas concluídas e os desafios resolvidos.</li>
      </ul>
      <p>
        Não guardamos sua foto, sua senha (o login é feito pelo Google), os tokens de acesso do
        Google nem o código que você digita nas aulas.
      </p>

      <h3>Para quê</h3>
      <p>
        Só para salvar seu progresso e mostrá-lo em qualquer aparelho em que você entrar. A base
        legal é a execução do serviço que você pediu ao criar a conta (LGPD, art. 7, V). Não há
        anúncios, venda ou compartilhamento para outros fins.
      </p>

      <h3>Quem processa os dados</h3>
      <p>
        O site roda na Vercel, o banco de dados é do Neon e o login é do Google. Os servidores podem
        ficar fora do Brasil (LGPD, art. 33).
      </p>

      <h3>Por quanto tempo</h3>
      <p>
        Até você apagar a conta. Cada sessão expira em 30 dias sem uso. Ao sair, a sessão é
        encerrada e o progresso some deste navegador (continua na conta).
      </p>

      <h3>Seus direitos</h3>
      <p>
        Você vê seus dados na própria tela e pode apagar a conta a qualquer momento em “Apagar
        conta”, no topo: nome, e-mail, sessões e progresso são removidos na hora, sem volta.
      </p>

      <h3>Idade</h3>
      <p>O site é para quem tem 13 anos ou mais, a idade mínima para ter uma conta Google.</p>

      <h3>Responsável e contato</h3>
      <p>
        A responsável pelo tratamento é a pessoa que mantém o MLLab.{' '}
        {contact ? (
          <>
            Contato: <span className="num">{contact}</span>.
          </>
        ) : (
          'Contato pelo repositório do projeto.'
        )}{' '}
        Em caso de incidente de segurança que afete seus dados, você e a ANPD serão avisados (LGPD,
        art. 48).
      </p>
    </section>
  );
}
