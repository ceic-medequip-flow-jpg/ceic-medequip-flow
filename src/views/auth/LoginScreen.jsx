import { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Eye, EyeOff } from 'lucide-react';
import { supabase } from '../../supabaseClient';
import logoCeic from '../../assets/logo-ceic.png';

export const LoginScreen = ({ onLogin, showNotification }) => {
    const [loginStr, setLoginStr] = useState('');
    const [passwordStr, setPasswordStr] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const doLogin = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        const inputLogin = (loginStr || '').trim();
        const inputSenha = (passwordStr || '').trim();

        try {
            const { data, error } = await supabase
                .from('ceic_usuarios')
                .select('*')
                .ilike('login', inputLogin)
                .eq('senha', String(inputSenha).trim())
                .maybeSingle();

            if (error || !data) {
                showNotification('error', 'Login ou senha inválidos.');
                setIsLoading(false);
                return;
            }

            // Verifica se é um usuário temporário e se expirou
            if (data.expires_at) {
                const now = new Date();
                const expiresAt = new Date(data.expires_at);
                if (now > expiresAt) {
                    showNotification('error', 'Seu login temporário expirou. Realize um novo cadastro.');
                    setIsLoading(false);
                    return;
                }
            }

            // Se chegou aqui, logou com sucesso
            const profile = {
                role: data.perfil,
                sector: data.setor_nome,
                login: data.login,
                badge: data.login,
                name: data.nome
            };
            onLogin(profile);

        } catch (err) {
            console.error('Erro no login:', err);
            showNotification('error', 'Erro de conexão com o servidor.');
        } finally {
            setIsLoading(false);
        }
    };

    const [isPlantonistaModalOpen, setIsPlantonistaModalOpen] = useState(false);
    const [planNome, setPlanNome] = useState('');
    const [planMatricula, setPlanMatricula] = useState('');
    const [planEmail, setPlanEmail] = useState('');
    const [planSenha, setPlanSenha] = useState('');
    const [planIsLoading, setPlanIsLoading] = useState(false);

    const handlePlantonistaRegister = async (e) => {
        e.preventDefault();
        setPlanIsLoading(true);

        try {
            const matricula = planMatricula.trim();
            const nome = planNome.trim();
            const email = planEmail.trim();
            const senha = planSenha.trim();

            if (!matricula || !nome || !email || !senha) {
                showNotification('error', 'Preencha todos os campos.');
                setPlanIsLoading(false);
                return;
            }

            if (!/^\d{4}$/.test(senha)) {
                showNotification('error', 'A senha deve conter exatamente 4 números.');
                setPlanIsLoading(false);
                return;
            }

            // 0. Verifica a Lista Branca
            const { data: authUser, error: authError } = await supabase
                .from('ceic_plantonistas_autorizados')
                .select('id')
                .eq('matricula', matricula)
                .ilike('email', email)
                .maybeSingle();

            if (authError || !authUser) {
                showNotification('error', 'Acesso negado. Matrícula ou e-mail não constam na lista de autorizados.');
                setPlanIsLoading(false);
                return;
            }

            // 1. Verifica se já existe o usuário (upsert manual se login for unique)
            const { data: existingUser } = await supabase
                .from('ceic_usuarios')
                .select('id')
                .eq('login', matricula)
                .maybeSingle();

            const expiresAt = new Date();
            expiresAt.setHours(expiresAt.getHours() + 12);
            const expiresAtIso = expiresAt.toISOString();

            if (existingUser) {
                const { error: updateError } = await supabase
                    .from('ceic_usuarios')
                    .update({
                        expires_at: expiresAtIso,
                        senha: senha,
                        nome: nome
                    })
                    .eq('login', matricula);
                if (updateError) throw updateError;
            } else {
                const { error: insertError } = await supabase
                    .from('ceic_usuarios')
                    .insert([{
                        login: matricula,
                        senha: senha,
                        nome: nome,
                        matricula: matricula,
                        perfil: 'OPERACIONAL',
                        setor_nome: 'CEIC',
                        expires_at: expiresAtIso
                    }]);
                if (insertError) throw insertError;
            }

            // 2. Registra no histórico de plantões
            const { error: histError } = await supabase
                .from('ceic_historico_plantoes')
                .insert([{
                    matricula: matricula,
                    nome: nome,
                    inicio_plantao: new Date().toISOString(),
                    fim_plantao: expiresAtIso
                }]);

            if (histError) console.error("Falha ao registrar histórico do plantão", histError);

            showNotification('success', 'Plantão registrado com sucesso! Validade de 12 horas. Faça o login.');
            setLoginStr(matricula);
            setPasswordStr(senha);
            setIsPlantonistaModalOpen(false);
            setPlanNome('');
            setPlanMatricula('');
            setPlanEmail('');
            setPlanSenha('');
        } catch (err) {
            console.error(err);
            showNotification('error', 'Erro ao cadastrar plantão. Verifique sua conexão.');
        } finally {
            setPlanIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
            <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center border border-gray-100">
                {/* CABEÇALHO DO LOGIN ATUALIZADO */}
                <div className="flex flex-col items-center mb-8 text-center">
                    <img
                        src={logoCeic}
                        alt="Logo CEIC Instituto Central"
                        className="h-28 w-auto object-contain mb-4 drop-shadow-sm"
                    />
                    {/* Opcional: Você pode manter ou remover o texto abaixo, já que o logo já diz CEIC */}
                    <h2 className="text-xl font-bold text-gray-800">Acesso ao Sistema</h2>
                </div>

                <form onSubmit={doLogin} className="space-y-4 text-left">
                    <div>
                        <label className="label">Login</label>
                        <input data-testid="login-input" type="text" className="input" value={loginStr} onChange={(e) => setLoginStr(e.target.value)} placeholder="Digite seu login" required autoFocus />
                    </div>
                    <div>
                        <label className="label">Senha</label>
                        <div className="relative">
                            <input data-testid="password-input" type={showPassword ? "text" : "password"} className="input pr-10" value={passwordStr} onChange={(e) => setPasswordStr(e.target.value)} placeholder="Sua senha" required />
                            <button type="button" onClick={() => setShowPassword(!showPassword)}
                                className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600"
                                title={showPassword ? "Ocultar senha" : "Mostrar senha"}
                            >
                                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                            </button>
                        </div>
                    </div>
                    <button data-testid="login-submit" type="submit" disabled={isLoading} className="btn-primary w-full mt-6 disabled:bg-gray-300 disabled:cursor-not-allowed">
                        {isLoading ? 'Autenticando...' : 'Entrar'}
                    </button>
                </form>

                <div className="mt-6 border-t border-gray-100 pt-4">
                    <button
                        type="button"
                        onClick={() => setIsPlantonistaModalOpen(true)}
                        className="text-xs text-gray-400 hover:text-blue-500 hover:underline transition-colors focus:outline-none"
                    >
                        Acesso Perfil Operacional
                    </button>
                </div>
            </div>

            {isPlantonistaModalOpen && createPortal(
                <div className="modal-overlay">
                    <div className="bg-white p-6 rounded-2xl shadow-2xl max-w-sm w-full animate-fade-in relative max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center mb-4 border-b border-gray-100 pb-2">
                            <h3 className="text-lg font-bold text-gray-800">Cadastro de Plantão (12h)</h3>
                            <button onClick={() => setIsPlantonistaModalOpen(false)} className="text-gray-400 hover:text-gray-600 focus:outline-none">
                                <X size={20} />
                            </button>
                        </div>
                        <p className="text-xs text-gray-500 mb-4">Este acesso é exclusivo para plantonistas eventuais do perfil Operacional e expirará automaticamente após 12 horas.</p>

                        <form onSubmit={handlePlantonistaRegister} className="space-y-4" autoComplete="off">
                            <div>
                                <label className="label">Nome Completo</label>
                                <input type="text" className="input" value={planNome} onChange={e => setPlanNome(e.target.value)} required placeholder="" autoComplete="new-password" />
                            </div>
                            <div>
                                <label className="label">Matrícula (Seu Login)</label>
                                <input type="text" className="input" value={planMatricula} onChange={e => setPlanMatricula(e.target.value)} required placeholder="" autoComplete="new-password" />
                            </div>
                            <div>
                                <label className="label">E-mail Corporativo</label>
                                <input type="email" className="input" value={planEmail} onChange={e => setPlanEmail(e.target.value)} required placeholder="" autoComplete="new-password" />
                            </div>
                            <div>
                                <label className="label">Senha <span className="text-gray-400 font-normal text-xs ml-1">(senha de 4 números)</span></label>
                                <input type="password" inputMode="numeric" maxLength={4} className="input" value={planSenha} onChange={e => setPlanSenha(e.target.value.replace(/\D/g, '').slice(0, 4))} required placeholder="" autoComplete="new-password" />
                            </div>
                            <button type="submit" disabled={planIsLoading} className="btn-primary w-full mt-2">
                                {planIsLoading ? 'Registrando...' : 'Confirmar Plantão'}
                            </button>
                        </form>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default LoginScreen;
