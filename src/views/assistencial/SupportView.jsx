import { useState } from 'react';
import { AlertCircle, Send, HelpCircle } from 'lucide-react';
import { supabase } from '../../supabaseClient';

export const SupportView = ({ userProfile, showNotification }) => {
    const [formData, setFormData] = useState({
        nome: '',
        unidade: userProfile?.name || userProfile?.sector || '',
        ramal: '',
        emailPrefix: '',
        tipo: 'Dúvida',
        mensagem: ''
    });
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!formData.nome || !formData.unidade || !formData.emailPrefix || !formData.mensagem) {
            showNotification('error', 'Preencha todos os campos obrigatórios.');
            return;
        }

        setIsSubmitting(true);
        try {
            const emailFull = formData.emailPrefix + '@hc.fm.usp.br';
            const payload = {
                nome: formData.nome,
                unidade: formData.unidade,
                ramal: formData.ramal,
                email: emailFull,
                tipo: formData.tipo,
                mensagem: formData.mensagem
            };

            const { error } = await supabase.from('ceic_suporte').insert([payload]);
            if (error) throw error;

            showNotification('success', 'Mensagem enviada com sucesso! A equipe de suporte analisará em breve.');
            setFormData({ ...formData, emailPrefix: '', ramal: '', tipo: 'Dúvida', mensagem: '' });
        } catch (error) {
            console.error('Erro ao enviar suporte:', error);
            showNotification('error', 'Erro ao enviar a mensagem. Tente novamente mais tarde.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="max-w-3xl mx-auto p-4 sm:p-6 animate-fade-in pb-24">
            <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2 mb-6">
                <HelpCircle className="text-blue-600" /> Suporte Técnico
            </h2>
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                <p className="text-gray-600 mb-6">Utilize este canal para encaminhar dúvidas, sugestões, elogios ou relatar problemas no sistema. Nossas equipes analisarão seu chamado o mais breve possível.</p>
                <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 p-4 rounded-xl mb-6 flex items-start gap-3">
                    <AlertCircle className="shrink-0 mt-0.5 text-yellow-600" size={20} />
                    <div>
                        <p className="font-bold text-sm mb-1">Horário de Atendimento: Segunda a sexta das 06h às 16h.</p>
                        <p className="text-sm">Fora do horário de atendimento e em casos de urgência/emergência, entre em contato com a CEIC através dos ramais <strong>6638</strong> ou <strong>6601</strong>.</p>
                    </div>
                </div>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="label">Nome Completo *</label>
                            <input type="text" className="input" value={formData.nome} onChange={e => setFormData({ ...formData, nome: e.target.value })} required />
                        </div>
                        <div>
                            <label className="label">Unidade / Setor *</label>
                            <input type="text" className="input bg-gray-100 text-gray-500 cursor-not-allowed" value={formData.unidade} disabled />
                        </div>
                        <div>
                            <label className="label">Ramal</label>
                            <input type="text" className="input" value={formData.ramal} onChange={e => setFormData({ ...formData, ramal: e.target.value })} placeholder="Ex: 9999" />
                        </div>
                        <div>
                            <label className="label">E-mail Institucional *</label>
                            <div className="flex">
                                <input type="text" className="input rounded-r-none border-r-0 focus:z-10 focus:ring-1" value={formData.emailPrefix} onChange={e => setFormData({ ...formData, emailPrefix: e.target.value.replace(/@.*/, '') })} placeholder="seunome" required />
                                <span className="inline-flex items-center px-3 rounded-r-lg border border-l-0 border-gray-300 bg-gray-50 text-gray-500 text-sm">@hc.fm.usp.br</span>
                            </div>
                        </div>
                    </div>
                    <div>
                        <label className="label">Tipo de Mensagem *</label>
                        <select className="input h-[50px]" value={formData.tipo} onChange={e => setFormData({ ...formData, tipo: e.target.value })} required>
                            <option value="Dúvida">Dúvida</option>
                            <option value="Sugestão">Sugestão</option>
                            <option value="Elogio">Elogio</option>
                            <option value="Problema">Problema / Falha</option>
                        </select>
                    </div>
                    <div>
                        <label className="label">Mensagem *</label>
                        <textarea className="input min-h-[120px] resize-y py-3" value={formData.mensagem} onChange={e => setFormData({ ...formData, mensagem: e.target.value })} placeholder="Descreva aqui sua demanda detalhadamente..." required></textarea>
                    </div>
                    <div className="pt-4">
                        <button type="submit" disabled={isSubmitting} className="w-full sm:w-auto px-8 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors shadow-lg shadow-blue-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">
                            <Send size={18} /> {isSubmitting ? 'Enviando...' : 'Enviar Mensagem'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default SupportView;
