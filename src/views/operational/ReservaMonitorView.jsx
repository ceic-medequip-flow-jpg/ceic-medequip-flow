import { useState, useEffect } from 'react';
import { Activity, Siren, CheckCircle, AlertCircle, X } from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { normUpper } from '../../utils/helpers';

export const ReservaMonitorView = ({ inventory, showNotification, userProfile }) => {
    const [utis, setUtis] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isContingencyModalOpen, setIsContingencyModalOpen] = useState(false);

    const [enfermeiroPlantao, setEnfermeiroPlantao] = useState(userProfile?.name || '');
    const [comunicadoA, setComunicadoA] = useState('');
    const [situacaoRegularizada, setSituacaoRegularizada] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [lastContingency, setLastContingency] = useState(null);

    useEffect(() => {
        const fetchUtis = async () => {
            setIsLoading(true);
            try {
                const { data, error } = await supabase.from('config_uti_leitos').select('*');
                if (error) throw error;
                setUtis(data || []);

                const { data: logData } = await supabase
                    .from('log_plano_contingencia')
                    .select('*')
                    .order('created_at', { ascending: false })
                    .limit(1);

                if (logData && logData.length > 0) {
                    setLastContingency(logData[0]);
                }
            } catch (err) {
                console.error(err);
                showNotification('error', 'Erro ao carregar configurações de UTIs.');
            } finally {
                setIsLoading(false);
            }
        };
        fetchUtis();
    }, []);

    const isVentilador = (type) => normUpper(type || '').includes('VENTILADOR PULMONAR INVASIVO');

    const somaLeitos = utis.reduce((acc, u) => acc + (u.quantidade_leitos || 0), 0);
    const minimoExigido = Math.floor(somaLeitos / 2) + Math.floor(somaLeitos / 5);

    const ventInventory = (inventory || []).filter(i => isVentilador(i.type));

    const countUsoNormal = (setorStr) => ventInventory.filter(i =>
        normUpper(i.location) === normUpper(setorStr) &&
        ['in_use', 'allocated', 'pickup_requested'].includes(i.status) &&
        i.patient_mv !== '99999999'
    ).length;

    const countBackupUti = (setorStr) => ventInventory.filter(i =>
        normUpper(i.location) === normUpper(setorStr) &&
        ['in_use', 'allocated', 'pickup_requested'].includes(i.status) &&
        i.patient_mv === '99999999'
    ).length;

    const totalEmUso = utis.reduce((acc, u) => acc + countUsoNormal(u.setor), 0);
    const totalBackupUti = utis.reduce((acc, u) => acc + countBackupUti(u.setor), 0);
    const totalDisponivelCeic = ventInventory.filter(i => i.status === 'available').length;

    const totalReserva = totalDisponivelCeic + totalBackupUti;

    let statusColor = 'green';
    let statusText = 'Em Conformidade';
    let requiresContingency = false;

    if (totalDisponivelCeic < minimoExigido) {
        if (totalReserva >= minimoExigido) {
            statusColor = 'yellow';
            statusText = 'Atenção: Reserva na CEIC baixa. Realocar de UTIs se necessário.';
        } else {
            statusColor = 'red';
            statusText = 'Déficit de Reserva! Mínimo não alcançado.';
            requiresContingency = true;
        }
    }

    const isPendingContingency = lastContingency && !lastContingency.situacao_regularizada;

    const handleSubmitContingency = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const payload = {
                enfermeiro_plantao: enfermeiroPlantao,
                comunicado_a: comunicadoA,
                situacao_regularizada: situacaoRegularizada
            };
            const { data, error } = await supabase.from('log_plano_contingencia').insert([payload]).select();
            if (error) throw error;

            showNotification('success', 'Plano de contingência registrado com sucesso.');
            setIsContingencyModalOpen(false);
            if (data && data.length > 0) setLastContingency(data[0]);
        } catch (err) {
            console.error(err);
            showNotification('error', 'Erro ao registrar plano de contingência.');
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isLoading) return <div className="p-8 text-center text-gray-500">Carregando painel...</div>;

    return (
        <div className="animate-fade-in p-6 max-w-6xl mx-auto space-y-6">
            <div className="flex justify-between items-end">
                <div>
                    <h2 className="text-2xl font-bold text-gray-800 flex items-center">
                        <Activity className="mr-2 text-blue-600" /> Monitor de Reserva de Ventiladores
                    </h2>
                    <p className="text-gray-500 text-sm mt-1">Visão Global de UTIs (Mínimo de {minimoExigido} exigidos para {somaLeitos} leitos)</p>
                </div>
                {requiresContingency && !isPendingContingency && (
                    <button onClick={() => setIsContingencyModalOpen(true)} className="btn-primary bg-red-600 hover:bg-red-700 focus:ring-red-500 animate-pulse flex items-center shadow-lg">
                        <Siren size={18} className="mr-2" /> Acionar Plano de Contingência
                    </button>
                )}
                {isPendingContingency && (
                    <div className="bg-red-100 text-red-700 px-4 py-2 rounded-lg font-bold border border-red-200 flex items-center shadow-sm">
                        <Siren size={18} className="mr-2" /> Plano de Contingência em Andamento
                    </div>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center justify-center">
                    <span className="text-sm font-semibold text-gray-500 mb-1">Total em Uso (Pacientes UTI)</span>
                    <span className="text-4xl font-bold text-gray-800">{totalEmUso}</span>
                </div>
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center justify-center">
                    <span className="text-sm font-semibold text-gray-500 mb-1">Total em Backup (Nas UTIs)</span>
                    <span className="text-4xl font-bold text-gray-800">{totalBackupUti}</span>
                </div>
                <div className={`p-6 rounded-xl shadow-sm border flex flex-col items-center justify-center text-center
                    ${statusColor === 'green' ? 'bg-green-50 border-green-200 text-green-800' :
                        statusColor === 'yellow' ? 'bg-yellow-50 border-yellow-200 text-yellow-800' :
                            'bg-red-50 border-red-200 text-red-800'}`}>
                    <span className="text-sm font-semibold opacity-80 mb-1">Total Disponível (CEIC)</span>
                    <span className="text-4xl font-bold">{totalDisponivelCeic}</span>
                    <span className="text-xs mt-2 font-medium">{statusText}</span>
                </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-4 border-b border-gray-100 bg-gray-50">
                    <h3 className="font-semibold text-gray-700">Distribuição por Unidade de Terapia Intensiva</h3>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-white border-b border-gray-100 text-gray-500">
                            <tr>
                                <th className="p-4 font-semibold">Unidade (Setor)</th>
                                <th className="p-4 font-semibold text-center w-32">Em Uso (Pacientes)</th>
                                <th className="p-4 font-semibold text-center w-32">Em Backup</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {utis.map((u) => {
                                const emUso = countUsoNormal(u.setor);
                                const emBackup = countBackupUti(u.setor);
                                return (
                                    <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="p-4 font-medium text-gray-800">{u.setor}</td>
                                        <td className="p-4 text-center font-bold text-gray-600">{emUso}</td>
                                        <td className="p-4 text-center font-bold text-blue-600">{emBackup}</td>
                                    </tr>
                                )
                            })}
                            {utis.length === 0 && (
                                <tr>
                                    <td colSpan="3" className="p-8 text-center text-gray-400">Nenhuma UTI configurada no sistema. Acesse a Configuração de Leitos de UTI.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {isContingencyModalOpen && (
                <div className="fixed inset-0 bg-black bg-opacity-50 z-[100] flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-slide-up">
                        <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-red-50">
                            <h3 className="text-xl font-bold text-red-800 flex items-center">
                                <Siren className="mr-2" /> Acionamento de Plano de Contingência
                            </h3>
                            <button onClick={() => setIsContingencyModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1 rounded-lg">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="p-6 overflow-y-auto bg-gray-50">
                            <div className="bg-white p-5 rounded-xl border border-red-100 mb-6 shadow-sm">
                                <h4 className="font-bold text-red-700 mb-3 text-lg">Orientações de Ação Imediata:</h4>
                                <ol className="list-decimal pl-5 space-y-2 text-gray-700 font-medium">
                                    <li>Fazer busca ativa nas UTIs para verificar se os ventiladores estão de acordo com o sistema.</li>
                                    <li>Verificar com as equipes multiprofissional se há pacientes com extubação inferior a 48h mas com baixo risco de intubação.</li>
                                    <li>Caso o estoque não seja regularizado, comunicar coordenação de enfermagem (Coordenação do CC/Divisão de enfermagem) solicitando acionamento do plano de contingência.</li>
                                </ol>
                            </div>

                            <form onSubmit={handleSubmitContingency} className="space-y-5 bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                                <div>
                                    <label className="label">Enfermeiro de Plantão na CEIC</label>
                                    <input
                                        type="text"
                                        className="input"
                                        value={enfermeiroPlantao}
                                        onChange={e => setEnfermeiroPlantao(e.target.value)}
                                        placeholder="Nome completo"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="label">A quem foi comunicado sobre o plano de contingência?</label>
                                    <input
                                        type="text"
                                        className="input"
                                        value={comunicadoA}
                                        onChange={e => setComunicadoA(e.target.value)}
                                        placeholder="Nome e cargo (ex: Maria Silva - Coordenadora do CC)"
                                        required
                                    />
                                </div>

                                <div className="pt-4 border-t border-gray-100">
                                    <label className="label text-base font-bold text-gray-800 mb-3 block">A situação foi regularizada após a busca ativa?</label>
                                    <div className="flex gap-4">
                                        <button
                                            type="button"
                                            onClick={() => setSituacaoRegularizada(true)}
                                            className={`flex-1 py-3 px-4 rounded-xl font-bold flex justify-center items-center transition-colors border-2
                                                ${situacaoRegularizada ? 'bg-green-100 border-green-500 text-green-700' : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'}`}
                                        >
                                            <CheckCircle size={20} className="mr-2" /> Sim, Regularizada
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setSituacaoRegularizada(false)}
                                            className={`flex-1 py-3 px-4 rounded-xl font-bold flex justify-center items-center transition-colors border-2
                                                ${!situacaoRegularizada ? 'bg-red-100 border-red-500 text-red-700' : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'}`}
                                        >
                                            <AlertCircle size={20} className="mr-2" /> Não, Contingência Mantida
                                        </button>
                                    </div>
                                </div>

                                <button type="submit" disabled={isSubmitting} className="btn-primary w-full h-[48px] text-lg font-bold mt-4">
                                    {isSubmitting ? 'Registrando...' : 'Gravar Registro de Auditoria'}
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ReservaMonitorView;
