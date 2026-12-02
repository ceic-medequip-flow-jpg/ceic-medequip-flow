import { useState, useEffect } from 'react';
import { Search, BadgeCheck, PlusCircle, Trash2, UserPlus } from 'lucide-react';
import { supabase } from '../../supabaseClient';

export const AdminPlantonistasAuthView = ({ showNotification }) => {
    const [auths, setAuths] = useState([]);
    const [search, setSearch] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);

    // Form state
    const [newMatricula, setNewMatricula] = useState('');
    const [newEmail, setNewEmail] = useState('');
    const [newNome, setNewNome] = useState('');

    const fetchAuths = async () => {
        setIsLoading(true);
        const { data, error } = await supabase
            .from('ceic_plantonistas_autorizados')
            .select('*')
            .order('created_at', { ascending: false });

        if (data) setAuths(data);
        if (error) console.error("Erro ao carregar autorizações", error);
        setIsLoading(false);
    };

    useEffect(() => {
        fetchAuths();
    }, []);

    const handleAddAuth = async (e) => {
        e.preventDefault();
        if (!newMatricula.trim() || !newEmail.trim() || !newNome.trim()) {
            showNotification('error', 'Preencha Matrícula, Nome e E-mail.');
            return;
        }

        setIsSaving(true);
        const { error } = await supabase
            .from('ceic_plantonistas_autorizados')
            .insert([{
                matricula: newMatricula.trim(),
                email: newEmail.trim(),
                nome: newNome.trim()
            }]);

        if (error) {
            if (error.code === '23505') {
                showNotification('error', 'Esta matrícula já está autorizada.');
            } else {
                showNotification('error', 'Erro ao adicionar autorização.');
            }
        } else {
            showNotification('success', 'Plantonista autorizado com sucesso!');
            setNewMatricula('');
            setNewEmail('');
            setNewNome('');
            fetchAuths();
        }
        setIsSaving(false);
    };

    const handleRemoveAuth = async (id) => {
        if (!window.confirm("Remover esta autorização? O plantonista não poderá mais iniciar plantões.")) return;

        const { error } = await supabase
            .from('ceic_plantonistas_autorizados')
            .delete()
            .eq('id', id);

        if (error) {
            showNotification('error', 'Erro ao remover autorização.');
        } else {
            showNotification('success', 'Autorização removida.');
            fetchAuths();
        }
    };

    const filtered = auths.filter(a =>
        (a.nome?.toLowerCase() || '').includes(search.toLowerCase()) ||
        (a.matricula?.toLowerCase() || '').includes(search.toLowerCase()) ||
        (a.email?.toLowerCase() || '').includes(search.toLowerCase())
    );

    return (
        <div className="animate-fade-in p-6 max-w-5xl mx-auto space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-gray-800 flex items-center">
                        <BadgeCheck className="mr-2 text-green-600" /> Lista Branca de Plantonistas
                    </h2>
                    <p className="text-sm text-gray-500">Gerencie quem tem autorização para iniciar plantões no sistema.</p>
                </div>
            </div>

            {/* Formulário de Adição */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <h3 className="text-lg font-semibold text-gray-800 mb-4 flex items-center">
                    <UserPlus size={20} className="mr-2 text-blue-600" /> Autorizar Novo Plantonista
                </h3>
                <form onSubmit={handleAddAuth} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                    <div>
                        <label className="label">Nome Completo</label>
                        <input type="text" className="input" value={newNome} onChange={e => setNewNome(e.target.value)} placeholder="Ex: Maria Souza" required />
                    </div>
                    <div>
                        <label className="label">Matrícula</label>
                        <input type="text" className="input" value={newMatricula} onChange={e => setNewMatricula(e.target.value)} placeholder="00000" required />
                    </div>
                    <div>
                        <label className="label">E-mail Corporativo</label>
                        <input type="email" className="input" value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="nome@hospital.com" required />
                    </div>
                    <button type="submit" disabled={isSaving} className="btn-primary w-full h-[42px] flex items-center justify-center">
                        {isSaving ? 'Adicionando...' : <><PlusCircle size={18} className="mr-2" /> Autorizar</>}
                    </button>
                </form>
            </div>

            {/* Lista de Autorizados */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-4 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
                    <h3 className="font-semibold text-gray-700">Plantonistas Autorizados</h3>
                    <div className="relative w-64">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={16} />
                        <input type="text" placeholder="Buscar na lista..." className="input pl-10 text-sm h-9"
                            value={search} onChange={e => setSearch(e.target.value)} />
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-white border-b border-gray-100 text-gray-500">
                            <tr>
                                <th className="p-4 font-semibold">Nome</th>
                                <th className="p-4 font-semibold">Matrícula</th>
                                <th className="p-4 font-semibold">E-mail Corporativo</th>
                                <th className="p-4 font-semibold text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {isLoading ? (
                                <tr><td colSpan="4" className="p-8 text-center text-gray-400">Carregando autorizações...</td></tr>
                            ) : filtered.length === 0 ? (
                                <tr><td colSpan="4" className="p-8 text-center text-gray-400">Nenhum plantonista na lista.</td></tr>
                            ) : filtered.map(a => (
                                <tr key={a.id} className="hover:bg-gray-50 transition-colors">
                                    <td className="p-4 font-medium text-gray-800">{a.nome}</td>
                                    <td className="p-4 text-gray-600 font-mono">{a.matricula}</td>
                                    <td className="p-4 text-gray-600">{a.email}</td>
                                    <td className="p-4 text-right">
                                        <button onClick={() => handleRemoveAuth(a.id)} className="text-red-500 hover:bg-red-50 p-2 rounded-lg transition-colors" title="Revogar autorização">
                                            <Trash2 size={18} />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default AdminPlantonistasAuthView;
