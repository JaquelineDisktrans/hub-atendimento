// Tela de autorização do MCP do Octadesk (OAuth do Supabase).
// A permissão real fica no servidor: octadesk.mcp_acesso decide quem consulta.

// Só o Claude pode ser autorizado aqui. Outra ferramenta com login precisa entrar nesta lista.
const DESTINOS_ACEITOS = ['claude.ai', 'claude.com', 'localhost', '127.0.0.1'];

const { supabaseUrl, supabaseKey } = window.HUB_CONFIG;
const sb = window.supabase.createClient(supabaseUrl, supabaseKey);
const pedidoId = new URLSearchParams(window.location.search).get('authorization_id');
const el = (id) => document.getElementById(id);

function mostrar({ mensagem = '', erro = '', login = false, pedido = false }) {
  el('mcpMensagem').textContent = mensagem;
  el('mcpErro').textContent = erro;
  el('mcpErro').hidden = !erro;
  el('mcpLogin').hidden = !login;
  el('mcpPedido').hidden = !pedido;
}

function destinoAceito(endereco) {
  const url = new URL(endereco);
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  return DESTINOS_ACEITOS.includes(url.hostname) && (url.protocol === 'https:' || (local && url.protocol === 'http:'));
}

function voltar(endereco) {
  if (!destinoAceito(endereco)) throw new Error('destino não aceito');
  window.location.assign(endereco);
}

async function carregarPedido() {
  const { data: sessao } = await sb.auth.getSession();
  if (!sessao.session) {
    mostrar({ mensagem: 'Entre com o seu login do hub para continuar.', login: true });
    return;
  }
  const { data, error } = await sb.auth.oauth.getAuthorizationDetails(pedidoId);
  if (error) throw error;
  if (!data.authorization_id) { // já autorizado antes
    voltar(data.redirect_url);
    return;
  }
  if (!destinoAceito(data.redirect_uri)) {
    mostrar({ erro: 'Este aplicativo não está liberado para conectar ao Octadesk.' });
    return;
  }
  el('mcpApp').textContent = data.client.name;
  el('mcpConta').textContent = sessao.session.user.email;
  el('mcpDestino').textContent = new URL(data.redirect_uri).hostname;
  mostrar({ pedido: true });
}

async function executar(acao) {
  try {
    await acao();
  } catch {
    mostrar({ erro: 'Não consegui concluir. O pedido pode ter vencido: volte ao Claude e clique em Conectar de novo.' });
  }
}

async function decidir(metodo) {
  mostrar({ mensagem: 'Concluindo…' });
  const { data, error } = await sb.auth.oauth[metodo](pedidoId, { skipBrowserRedirect: true });
  if (error) throw error;
  voltar(data.redirect_url);
}

async function entrar(evento) {
  evento.preventDefault();
  const { error } = await sb.auth.signInWithPassword({ email: el('mcpEmail').value.trim(), password: el('mcpSenha').value });
  el('mcpSenha').value = '';
  if (error) {
    mostrar({ mensagem: 'Entre com o seu login do hub para continuar.', login: true, erro: 'E-mail ou senha incorretos.' });
    return;
  }
  await carregarPedido();
}

el('mcpLogin').addEventListener('submit', (evento) => executar(() => entrar(evento)));
el('mcpAutorizar').addEventListener('click', () => executar(() => decidir('approveAuthorization')));
el('mcpRecusar').addEventListener('click', () => executar(() => decidir('denyAuthorization')));

if (pedidoId) {
  executar(carregarPedido);
} else {
  mostrar({ mensagem: 'Esta página abre sozinha quando você conecta o Claude ao Octadesk. Não há nada para fazer aqui.' });
}
