import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { User, Search, PlusCircle, X, Edit, Trash2 } from 'lucide-react';
import { supabase } from '../../supabaseClient';

export const AdminUsersView = ({ onLogout }) => {
    const [users, setUsers] = useState([]);
    const [search, setSearch] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [formData, setFormData] = useState({ login: '', senha: '', perfil: 'ASSISTENCIAL', setor_nome: '' });

    const fetchUsers = async () => {
        const { data } = await supabase.from('ceic_usuarios').select('*').order('login');
        if (data) setUsers(data);
    };

    useEffect(() => { fetchUsers(); }, []);

    const filtered = users.filter(u =>
        (u.login?.toLowerCase() || '').includes(search.toLowerCase()) ||
        (u.setor_nome?.toLowerCase() || '').includes(search.toLowerCase())
    );

    const handleSave = async (e) => {
        e.preventDefault();
        try {
            const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
            const payload = {
                login: norm(formData.login),
                perfil: norm(formData.perfil),
                setor_nome: norm(formData.setor_nome),
                nome: norm(formData.setor_nome)
            };

            if (formData.senha) payload.senha = formData.senha; // Só atualiza senha se preencheu

            let response;
            if (editingId) {
                response = await supabase.from('ceic_usuarios').update(payload).eq('id', editingId).select();
            } else {
                if (!formData.senha) {
                    alert("Senha é obrigatória para novos usuários!");
                    return;
                }
                response = await supabase.from('ceic_usuarios').insert([payload]).select();
            }

            const { data, error } = response;
            if (error || !data || data.length === 0) {
                throw new Error('Operação não persistiu no banco');
            }

            setModalOpen(false);
            fetchUsers();
        } catch (error) {
            console.error("Erro ao salvar usuário:", error);
            alert(`Erro ao salvar: ${error.message}`);
        }
    };

    const handleDelete = async (id, login) => {
        if (confirm(`Tem certeza que deseja excluir o usuário ${login}?`)) {
            try {
                const { data, error } = await supabase.from('ceic_usuarios').delete().eq('id', id).select();
                if (error || !data || data.length === 0) {
                    throw new Error('Operação não persistiu no banco');
                }
                fetchUsers();
            } catch (error) {
                console.error("Erro ao excluir usuário:", error);
                alert(`Erro ao excluir: ${error.message}`);
            }
        }
    };

    const openModal = (u = null) => {
        if (u) {
            setEditingId(u.id);
            setFormData({ login: u.login, senha: '', perfil: u.perfil, setor_nome: u.setor_nome || '' });
        } else {
            setEditingId(null);
            setFormData({ login: '', senha: '', perfil: 'ASSISTENCIAL', setor_nome: '' });
        }
        setModalOpen(true);
    };

    return (
        <div className="pb-20 animate-fade-in max-w-6xl mx-auto">
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2"><User className="text-blue-600" /> Gestão de Usuários</h2>
                <button onClick={() => openModal()} className="btn-primary flex items-center gap-2"><PlusCircle size={20} /> Novo Usuário</button>
            </div>
            <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 mb-6">
                <div className="relative w-full md:w-96"><Search className="absolute left-3 top-2.5 text-gray-400" size={18} /><input className="input pl-10" placeholder="Buscar por login ou setor..." value={search} onChange={e => setSearch(e.target.value)} /></div>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 border-b border-gray-200">
                        <tr><th className="p-4 font-bold text-gray-500">LOGIN</th><th className="p-4 font-bold text-gray-500">SETOR</th><th className="p-4 font-bold text-gray-500">PERFIL</th><th className="p-4 font-bold text-gray-500 text-right">AÇÕES</th></tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {filtered.map(u => (
                            <tr key={u.id} className="hover:bg-gray-50">
                                <td className="p-4 font-mono font-bold text-gray-800">{u.login}</td>
                                <td className="p-4 text-gray-600">{u.setor_nome || '-'}</td>
                                <td className="p-4"><span className="bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs font-bold">{u.perfil}</span></td>
                                <td className="p-4 text-right">
                                    <button onClick={() => openModal(u)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg"><Edit size={18} /></button>
                                    <button onClick={() => handleDelete(u.id, u.login)} className="p-2 text-red-600 hover:bg-red-50 rounded-lg"><Trash2 size={18} /></button>
                                </td>
                            </tr>
                        ))}
                        {filtered.length === 0 && (
                            <tr>
                                <td colSpan="4" className="p-8 text-center text-gray-500">Nenhum usuário encontrado.</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {modalOpen && createPortal(
                <div className="modal-overlay z-50">
                    <div className="bg-white p-6 rounded-2xl shadow-2xl w-full max-w-md animate-fade-in max-h-[85vh] overflow-y-auto">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                                <User className="text-blue-600" size={20} />
                                {editingId ? 'Editar Usuário' : 'Novo Usuário'}
                            </h3>
                            <button onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
                        </div>
                        <form onSubmit={handleSave} className="space-y-4">
                            <div><label className="label">Login *</label><input className="input uppercase font-mono" value={formData.login} onChange={e => setFormData({ ...formData, login: e.target.value })} required autoFocus /></div>
                            <div><label className="label">{editingId ? 'Nova Senha (deixe em branco para manter)' : 'Senha *'}</label><input type="password" className="input" value={formData.senha} onChange={e => setFormData({ ...formData, senha: e.target.value })} /></div>
                            <div><label className="label">Perfil *</label><select className="input" value={formData.perfil} onChange={e => setFormData({ ...formData, perfil: e.target.value })}>
                                <option value="ASSISTENCIAL">ASSISTENCIAL</option><option value="OPERACIONAL">OPERACIONAL</option><option value="GESTAO">GESTAO</option><option value="ADMIN">ADMIN</option><option value="TESTE">TESTE</option>
                            </select></div>
                            <div><label className="label">Nome do Setor</label><input className="input uppercase" value={formData.setor_nome} onChange={e => setFormData({ ...formData, setor_nome: e.target.value })} placeholder="Ex: UTI DA EMERGENCIA" /></div>
                            <div className="flex gap-3 pt-4"><button type="button" onClick={() => setModalOpen(false)} className="flex-1 py-2.5 text-gray-600 font-bold bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors">Cancelar</button><button type="submit" className="flex-1 py-2.5 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors shadow-lg shadow-blue-200">Salvar</button></div>
                        </form>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default AdminUsersView;
