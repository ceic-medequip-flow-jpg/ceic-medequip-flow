import { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { User, Clock, Search, PlusCircle, MapPin, X, Database, Edit, Trash2, ArrowRight, Link2 } from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { normUpper, normLower } from '../../utils/helpers';
import { StatusBadge } from '../../components/SharedUI';

export const AdminFleetCRUD = ({ inventory, onAdd, onEdit, onDelete, showNotification, onReturnByTag }) => {
    const [search, setSearch] = useState('');
    const [selectedType, setSelectedType] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isRegroupModalOpen, setIsRegroupModalOpen] = useState(false);
    const [linkingAccessory, setLinkingAccessory] = useState(null);
    const [targetLinkTag, setTargetLinkTag] = useState('');
    const [editingId, setEditingId] = useState(null);

    const [viewMode, setViewMode] = useState('current');
    const [historyStartDate, setHistoryStartDate] = useState(() => {
        const d = new Date(); d.setDate(d.getDate() - 7);
        return d.toISOString().slice(0, 16);
    });
    const [historyEndDate, setHistoryEndDate] = useState(() => {
        return new Date().toISOString().slice(0, 16);
    });
    const [historyLogs, setHistoryLogs] = useState([]);
    const [isLoadingHistory, setIsLoadingHistory] = useState(false);
    const [timelineModalItem, setTimelineModalItem] = useState(null);
    const [timelineLogs, setTimelineLogs] = useState([]);
    const [isLoadingTimeline, setIsLoadingTimeline] = useState(false);

    const fetchHistory = async () => {
        setIsLoadingHistory(true);
        try {
            let startTs = String(historyStartDate);
            if (startTs.includes(' ') && !startTs.includes('T')) startTs = startTs.replace(' ', 'T');

            let endTs = String(historyEndDate);
            if (endTs.includes(' ') && !endTs.includes('T')) endTs = endTs.replace(' ', 'T');

            const { data, error } = await supabase
                .from('log_movimentacao_equipamentos')
                .select('*')
                .gte('data_transferencia', new Date(startTs).toISOString())
                .lte('data_transferencia', new Date(endTs).toISOString())
                .order('data_transferencia', { ascending: false });

            if (error) throw error;

            const enriched = (data || []).map(log => {
                const eq = inventory.find(i => i.id === log.equipamento_id);
                return {
                    ...log,
                    tag: eq?.tag || 'DESCONHECIDO',
                    model: eq?.model || 'DESCONHECIDO',
                    type: eq?.type || 'DESCONHECIDO'
                };
            });
            setHistoryLogs(enriched);
        } catch (err) {
            console.error(err);
            showNotification('error', 'Erro ao carregar histórico: ' + err.message);
        } finally {
            setIsLoadingHistory(false);
        }
    };

    const fetchTimeline = async (equipment) => {
        setTimelineModalItem(equipment);
        setIsLoadingTimeline(true);
        try {
            const { data, error } = await supabase
                .from('log_movimentacao_equipamentos')
                .select('*')
                .eq('equipamento_id', equipment.id)
                .order('data_transferencia', { ascending: false });

            if (error) throw error;
            setTimelineLogs(data || []);
        } catch (err) {
            console.error(err);
            showNotification('error', 'Erro ao carregar linha do tempo: ' + err.message);
        } finally {
            setIsLoadingTimeline(false);
        }
    };

    const initialFormState = {
        tag: '', model: '', type: '', status: 'available', location: 'CEIC'
    };
    const [formData, setFormData] = useState(initialFormState);

    const types = useMemo(() => {
        const uniqueTypes = new Set(inventory.map(i => i.type || 'Outros'));
        return Array.from(uniqueTypes).sort();
    }, [inventory]);

    const filteredInventory = inventory.filter(item => {
        const matchesSearch = item.tag.toLowerCase().includes(search.toLowerCase()) ||
            item.model.toLowerCase().includes(search.toLowerCase()) ||
            item.type.toLowerCase().includes(search.toLowerCase());
        const matchesType = selectedType ? item.type === selectedType : true;
        return matchesSearch && matchesType;
    });

    const escapeCsv = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;

    const handleExportExcel = () => {
        if (filteredInventory.length === 0) return;
        const headers = ['TAG', 'TIPO', 'MODELO', 'STATUS', 'LOCAL'];
        let csvContent = headers.join(';') + '\n';
        filteredInventory.forEach(item => {
            const row = [item.tag, item.type, item.model, item.status, item.location];
            csvContent += row.map(escapeCsv).join(';') + '\n';
        });
        const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `frota_${selectedType || 'todos'}.csv`;
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleExportPdf = () => {
        if (filteredInventory.length === 0) return;
        const printWindow = window.open('', '', 'width=800,height=600');
        if (!printWindow) {
            alert("O navegador bloqueou a janela pop-up. Permita pop-ups para gerar o PDF.");
            return;
        }
        const dateStr = new Date().toLocaleString('pt-BR');
        const html = `
            <html><head><title>Relatório de Frota</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 20px; }
                table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 12px; }
                th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
                th { background-color: #f4f4f4; }
            </style></head>
            <body>
                <h2>Relatório de Frota: ${selectedType || 'Todos'}</h2>
                <p>Gerado em: ${dateStr} | Total: ${filteredInventory.length} itens</p>
                <table>
                    <thead><tr><th>TAG</th><th>Tipo</th><th>Modelo</th><th>Status</th><th>Local</th></tr></thead>
                    <tbody>${filteredInventory.map(i => `<tr><td>${i.tag}</td><td>${i.type}</td><td>${i.model}</td><td>${i.status}</td><td>${i.location}</td></tr>`).join('')}</tbody>
                </table>
                <script>window.onload = function() { window.print(); window.close(); }</script>
            </body></html>
        `;
        printWindow.document.open();
        printWindow.document.write(html);
        printWindow.document.close();
    };

    const openModal = (item = null) => {
        if (item) {
            setEditingId(item.id);
            setFormData({
                tag: item.tag, model: item.model, type: item.type, status: item.status, location:
                    item.location
            });
        } else {
            setEditingId(null);
            setFormData(initialFormState);
        }
        setIsModalOpen(true);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!formData.tag.trim() || !formData.model.trim() || !formData.type.trim()) {
            showNotification('error', 'Preencha os campos TAG, Modelo e Tipo.');
            return;
        }

        const activeStatuses = ['available', 'in_use'];
        const tagExists = inventory.some(i =>
            normUpper(i.tag) === normUpper(formData.tag) &&
            activeStatuses.includes(normLower(i.status)) &&
            i.id !== editingId
        );
        if (tagExists) {
            showNotification('error', 'REGRA_NEGOCIO_EQUIPAMENTO_ATIVO_DUPLICADO: Já existe equipamento ativo com esta TAG.');
            return;
        }

        if (editingId) {
            onEdit(editingId, { ...formData, tag: formData.tag.toUpperCase() });
        } else {
            onAdd({ ...formData, tag: formData.tag.toUpperCase() });
        }
        setIsModalOpen(false);
    };

    return (
        <div className="pb-20 animate-fade-in max-w-6xl mx-auto" data-testid="equipment-management-screen">
            {isModalOpen && createPortal(
                <div className="modal-overlay z-50">
                    <div
                        className="bg-white p-6 rounded-2xl shadow-2xl max-w-md w-full animate-fade-in max-h-[85vh] overflow-y-auto">
                        <div className="flex justify-between items-center mb-5 border-b pb-3">
                            <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                                <Database size={20} className="text-purple-600" />
                                {editingId ? 'Editar Equipamento' : 'Novo Equipamento'}
                            </h3>
                            <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                                <X size={20} />
                            </button>
                        </div>
                        <form onSubmit={handleSubmit} className="space-y-4" data-testid="equipment-form">
                            <div>
                                <label className="label">TAG do Patrimônio *</label>
                                <input data-testid="equipment-tag-input" className="input font-mono uppercase" value={formData.tag}
                                    onChange={e => setFormData({ ...formData, tag: String(e.target.value).toUpperCase() })}
                                    placeholder="Ex: EVEN0001" autoFocus />
                            </div>
                            <div>
                                <label className="label">Modelo do Equipamento *</label>
                                <input data-testid="equipment-model-input" className="input" value={formData.model} onChange={e =>
                                    setFormData({ ...formData, model: e.target.value })} placeholder="Ex: Bennett 840" />
                            </div>
                            <div>
                                <label className="label">Tipo Genérico (Categoria) *</label>
                                <input data-testid="equipment-type-input" className="input uppercase" value={formData.type} onChange={e =>
                                    setFormData({ ...formData, type: String(e.target.value).toUpperCase() })} placeholder="Ex: VMI" />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="label">Status</label>
                                    <select data-testid="equipment-status-select" className="input" value={formData.status} onChange={e =>
                                        setFormData({ ...formData, status: e.target.value })}>
                                        <option value="available">Disponível</option>
                                        <option value="in_use">Em Uso</option>
                                        <option value="pickup_requested">Devolução Solicitada</option>
                                        <option value="maintenance">Manutenção</option>
                                        <option value="cleaning">Higienização</option>
                                        <option value="preventive">Ag. Preventiva</option>
                                        <option value="backup">Backup (Restrito)</option>
                                        <option value="inactive">Inativo (Baixa)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="label">Localização</label>
                                    <input className="input" list="locationOptions"
                                        value={formData.location} onChange={e => setFormData({
                                            ...formData,
                                            location: e.target.value
                                        })} placeholder="Ex: CEIC" />
                                    <datalist id="locationOptions">
                                        <option value="CEIC" />
                                        <option value="Ag. Preventiva" />
                                        <option value="Engenharia Clínica" />
                                        <option value="Higienização CEIC" />
                                        {['03DN', '03DS', '04GN', '04GS', '04CC', '04DN', '04DS', 'Centro Cirúrgico'].map(l =>
                                            <option key={l} value={l} />)}
                                    </datalist>
                                </div>
                            </div>
                            <div className="pt-4 flex gap-3">
                                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 py-2 bg-gray-100 text-gray-600 font-bold rounded-xl hover:bg-gray-200">Cancelar</button>
                                <button data-testid="equipment-save-button" type="submit"
                                    className="flex-1 py-2 bg-purple-600 text-white font-bold rounded-xl hover:bg-purple-700 shadow-md shadow-purple-200">Salvar
                                    Dados</button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {isRegroupModalOpen && createPortal(
                <div className="modal-overlay z-[60]">
                    <div className="bg-white p-6 rounded-2xl shadow-2xl max-w-4xl w-full animate-fade-in max-h-[85vh] flex flex-col">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-xl font-bold text-gray-800 flex items-center gap-2"><Link2 className="text-orange-600" /> Acessórios Órfãos / Retidos</h3>
                            <button onClick={() => setIsRegroupModalOpen(false)}><X className="text-gray-400" /></button>
                        </div>
                        <p className="text-sm text-gray-600 mb-4">Abaixo estão os acessórios de kits (Cabos, Células, Cassetes, Umidificadores) que ficaram retidos nos setores após o recolhimento do equipamento principal. Você pode forçar o retorno deles para a CEIC clicando em "Devolver para CEIC".</p>

                        <div className="flex-1 overflow-y-auto mb-4 border border-gray-100 rounded-xl relative min-h-[300px]">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-50 border-b border-gray-100 sticky top-0 shadow-sm">
                                    <tr>
                                        <th className="p-3 font-bold text-gray-500 uppercase">Acessório (TAG)</th>
                                        <th className="p-3 font-bold text-gray-500 uppercase">Setor Retido</th>
                                        <th className="p-3 font-bold text-gray-500 uppercase text-right">Ação</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {inventory.filter(e => {
                                        const isAccessory = normUpper(e.type).includes('CABO DE CAPNOGRAFIA') || normUpper(e.type).includes('CELULA DE CAPNOGRAFIA') || normUpper(e.type).includes('CÉLULA DE CAPNOGRAFIA') || normUpper(e.type).includes('CASSETE') || normUpper(e.type).includes('UMIDIFICADOR');
                                        return isAccessory && e.location !== 'CEIC' && e.status !== 'inativo' && e.status !== 'maintenance';
                                    }).length === 0 && (
                                            <tr><td colSpan="3" className="p-8 text-center text-gray-400">Nenhum acessório órfão encontrado nos setores. Todos estão na base ou acompanhando pacientes.</td></tr>
                                        )}
                                    {inventory.filter(e => {
                                        const isAccessory = normUpper(e.type).includes('CABO DE CAPNOGRAFIA') || normUpper(e.type).includes('CELULA DE CAPNOGRAFIA') || normUpper(e.type).includes('CÉLULA DE CAPNOGRAFIA') || normUpper(e.type).includes('CASSETE') || normUpper(e.type).includes('UMIDIFICADOR');
                                        return isAccessory && e.location !== 'CEIC' && e.status !== 'inativo' && e.status !== 'maintenance';
                                    }).map(acc => (
                                        <tr key={acc.id} className={`border-b border-gray-50 hover:bg-gray-50 ${linkingAccessory?.id === acc.id ? 'bg-purple-50' : ''}`}>
                                            <td className="p-3">
                                                <div className="font-bold text-gray-800">{acc.tag}</div>
                                                <div className="text-xs text-gray-500">{acc.type}</div>
                                            </td>
                                            <td className="p-3 font-bold text-orange-600">{acc.location} <span className="text-xs text-gray-400 font-normal">({acc.patient_mv || 'Sem MV'})</span></td>
                                            <td className="p-3 text-right">
                                                <div className="flex justify-end gap-2">
                                                    <button onClick={() => { setLinkingAccessory(acc); setTargetLinkTag(''); }} className="px-3 py-1.5 bg-purple-100 text-purple-700 font-bold text-xs rounded-lg hover:bg-purple-200 transition-colors">
                                                        Vincular...
                                                    </button>
                                                    <button onClick={async () => {
                                                        if (window.confirm(`Tem certeza que este ${acc.type} (${acc.tag}) foi recolhido fisicamente e deve ser retornado à base CEIC?`)) {
                                                            if (onReturnByTag) {
                                                                await onReturnByTag({ tag: acc.tag, hasDefect: false, defectDescription: '', returnedAllAccessories: true, unitNotified: false, patientDamage: false, notificationNumber: '' });
                                                                showNotification('success', 'Acessório devolvido para a base e reagrupado ao estoque!');
                                                                if (linkingAccessory?.id === acc.id) setLinkingAccessory(null);
                                                            } else {
                                                                showNotification('error', 'Função de devolução não injetada corretamente na Gestão de Frota.');
                                                            }
                                                        }
                                                    }} className="px-3 py-1.5 bg-gray-900 text-white font-bold text-xs rounded-lg hover:bg-black transition-colors">
                                                        Devolver
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {linkingAccessory && (
                            <div className="mt-2 p-4 border border-purple-200 bg-purple-50 rounded-xl animate-fade-in shadow-sm">
                                <h4 className="font-bold text-purple-900 mb-2 flex items-center gap-2"><Link2 size={16} /> Vincular "{linkingAccessory.tag}" a qual Equipamento Principal?</h4>
                                <div className="flex flex-col md:flex-row gap-3 items-center">
                                    <div className="flex-1 w-full relative">
                                        <input
                                            list="mainEquipmentsList"
                                            className="input w-full bg-white font-mono uppercase"
                                            placeholder="Digite ou selecione a TAG do equipamento principal..."
                                            value={targetLinkTag}
                                            onChange={(e) => setTargetLinkTag(e.target.value.toUpperCase())}
                                        />
                                        <datalist id="mainEquipmentsList">
                                            {inventory.filter(e => {
                                                if (e.tag === linkingAccessory.tag || e.status === 'inativo') return false;

                                                const accType = normUpper(linkingAccessory.type);
                                                const mainType = normUpper(e.type);

                                                if (accType.includes('CAPNOGRAFIA')) {
                                                    return mainType.includes('MODULO DE CAPNOGRAFIA') || mainType.includes('MÓDULO DE CAPNOGRAFIA');
                                                } else if (accType.includes('CASSETE') || accType.includes('UMIDIFICADOR')) {
                                                    return mainType.includes('VENTILADOR') || mainType.includes('ALTO FLUXO');
                                                }
                                                return !mainType.includes('CABO') && !mainType.includes('CELULA') && !mainType.includes('CÉLULA') && !mainType.includes('CASSETE') && !mainType.includes('UMIDIFICADOR');
                                            }).map(e => (
                                                <option key={e.tag} value={e.tag}>{e.type} ({e.location})</option>
                                            ))}
                                        </datalist>
                                    </div>
                                    <div className="flex gap-2 w-full md:w-auto">
                                        <button onClick={() => {
                                            const targetEq = inventory.find(e => e.tag === targetLinkTag);
                                            if (!targetEq) { showNotification('error', 'Equipamento principal não encontrado.'); return; }
                                            if (window.confirm(`Deseja vincular o acessório ${linkingAccessory.tag} ao equipamento ${targetEq.tag}? O acessório passará a estar em ${targetEq.location} com o mesmo status do equipamento principal.`)) {
                                                onEdit(linkingAccessory.id, {
                                                    location: targetEq.location,
                                                    status: targetEq.status,
                                                    patient_mv: targetEq.patient_mv || '',
                                                    transferTo: targetEq.transferTo || '',
                                                    transferStatus: targetEq.transferStatus || ''
                                                });
                                                showNotification('success', `Acessório ${linkingAccessory.tag} vinculado ao ${targetEq.tag} com sucesso.`);
                                                setLinkingAccessory(null);
                                            }
                                        }} className="px-4 py-2 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700 w-full md:w-auto">Confirmar</button>
                                        <button onClick={() => setLinkingAccessory(null)} className="px-4 py-2 bg-white text-gray-700 font-bold rounded-lg border border-gray-200 hover:bg-gray-50 w-full md:w-auto">Cancelar</button>
                                    </div>
                                </div>
                                <p className="text-xs text-purple-700 mt-2">O acessório será logicamente transferido para o mesmo setor e paciente do equipamento principal selecionado.</p>
                            </div>
                        )}
                    </div>
                </div>,
                document.body
            )}

            <div
                className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                    <Database className="text-purple-600" /> Gestão da Frota
                </h2>
                <div className="flex gap-2">
                    <button onClick={() => setIsRegroupModalOpen(true)} className="h-[44px] px-4 bg-orange-600 text-white font-bold rounded-xl hover:bg-orange-700 flex items-center shadow-lg shadow-orange-200 transition-colors">
                        <Link2 size={20} className="mr-2" /> Reagrupar Acessórios (Kits)
                    </button>
                    <button data-testid="create-equipment-button" onClick={() => openModal()} className="h-[44px] px-4 bg-purple-600 text-white font-bold rounded-xl hover:bg-purple-700 flex items-center shadow-lg shadow-purple-200 transition-colors">
                        <PlusCircle size={20} className="mr-2" /> Adicionar Equipamento
                    </button>
                </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden animate-fade-in">
                <div
                    className="p-4 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-col md:flex-row gap-4 w-full md:w-auto flex-1">
                        <div className="relative w-full md:w-96">
                            <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
                            <input data-testid="equipment-search-input" className="input pl-10 bg-white"
                                placeholder="Buscar por TAG, Modelo ou Tipo..." value={search} onChange={e =>
                                    setSearch(e.target.value)} />
                        </div>
                        <select
                            className="input bg-white w-full md:w-64"
                            value={selectedType} onChange={(e) => setSelectedType(e.target.value)}>
                            <option value="">Todos os Tipos</option>
                            {types.map(type => <option key={type} value={type}>{type}</option>)}
                        </select>
                    </div>
                    <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-end">
                        <span className="text-sm font-bold text-gray-500">Total: {filteredInventory.length} itens</span>
                        <div className="flex gap-2">
                            <button onClick={handleExportExcel} disabled={filteredInventory.length === 0} className="px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 font-bold text-xs hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed">Exportar Excel</button>
                            <button onClick={handleExportPdf} disabled={filteredInventory.length === 0} className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 font-bold text-xs hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed">Exportar PDF</button>
                        </div>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="bg-white border-b border-gray-200">
                            <tr>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">TAG</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Equipamento</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase">Status Local</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 bg-white">
                            {filteredInventory.length > 0 ? filteredInventory.map(item => (
                                <tr key={item.id} data-testid="equipment-row" className="hover:bg-gray-50 transition-colors">
                                    <td data-testid="equipment-real-tag" className="p-4 font-mono font-bold text-gray-800">{item.tag}</td>
                                    <td className="p-4 text-sm">
                                        <div className="font-bold text-gray-800">{item.type}</div>
                                        <div className="text-xs text-gray-500">{item.model}</div>
                                    </td>
                                    <td data-testid="equipment-real-status" className="p-4 text-sm">
                                        <StatusBadge status={item.status} /> <span
                                            data-testid="equipment-real-location"
                                            className="text-xs text-gray-400 block mt-1">{item.location}</span>
                                    </td>
                                    <td className="p-4 flex gap-1">
                                        <button onClick={() => fetchTimeline(item)} className="p-2 text-blue-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors" title="Ver Linha do Tempo">
                                            <Clock size={18} />
                                        </button>
                                        <button onClick={() => openModal(item)} className="p-2 text-purple-600 hover:text-purple-800 hover:bg-purple-50 rounded-lg transition-colors" title="Editar">
                                            <Edit size={18} />
                                        </button>
                                        <button onClick={() => {
                                            const confirmText = window.prompt('ATENÇÃO: A exclusão permanente apaga todo o histórico.\n\nPara inativar o equipamento (RECOMENDADO), feche este aviso e altere o status para "Inativo (Baixa)" clicando no botão Editar.\n\nSe você realmente precisa EXCLUIR do banco de dados, digite a palavra EXCLUIR abaixo:');
                                            if (confirmText === 'EXCLUIR') {
                                                onDelete(item.id);
                                            } else if (confirmText !== null) {
                                                alert('Exclusão cancelada. Palavra de segurança incorreta ou vazia.');
                                            }
                                        }} className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors" title="Excluir Permanentemente">
                                            <Trash2 size={18} />
                                        </button>
                                    </td>
                                </tr>
                            )) : (
                                <tr>
                                    <td colSpan="5" className="p-8 text-center text-gray-500">
                                        Nenhum equipamento encontrado na busca.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {timelineModalItem && createPortal(
                <div className="modal-overlay z-50">
                    <div className="bg-white p-6 rounded-2xl shadow-2xl max-w-2xl w-full animate-fade-in max-h-[85vh] overflow-hidden flex flex-col">
                        <div className="flex justify-between items-center mb-5 border-b pb-3 shrink-0">
                            <h3 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                                <Clock size={22} className="text-blue-600" /> Linha do Tempo: {timelineModalItem.tag}
                            </h3>
                            <div className="flex gap-3 items-center">
                                <button onClick={() => {
                                    const printWindow = window.open('', '', 'width=800,height=600');
                                    if (!printWindow) return alert('Permita pop-ups para gerar o PDF.');
                                    const html = `
                                        <html><head><title>Relatório de Movimentação - ${timelineModalItem.tag}</title>
                                        <style>
                                            body { font-family: Arial, sans-serif; padding: 20px; color: #333; }
                                            .header { border-bottom: 2px solid #6b21a8; padding-bottom: 10px; margin-bottom: 20px; }
                                            .meta { font-size: 14px; margin-bottom: 20px; color: #555; }
                                            table { width: 100%; border-collapse: collapse; font-size: 12px; }
                                            th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
                                            th { background-color: #f4f4f4; color: #333; }
                                            .obs { font-style: italic; color: #666; font-size: 11px; }
                                        </style></head>
                                        <body>
                                            <div class="header">
                                                <h2>Linha do Tempo de Equipamento</h2>
                                                <h3>TAG: ${timelineModalItem.tag} - ${timelineModalItem.type || 'Desconhecido'}</h3>
                                            </div>
                                            <div class="meta">
                                                <p><strong>Gerado em:</strong> ${new Date().toLocaleString('pt-BR')}</p>
                                                <p><strong>Total de Movimentações Registradas:</strong> ${timelineLogs.length}</p>
                                            </div>
                                            <table>
                                                <thead>
                                                    <tr>
                                                        <th>Data/Hora</th>
                                                        <th>Origem ➔ Destino</th>
                                                        <th>Tempo na Origem</th>
                                                        <th>Responsável</th>
                                                        <th>Observações</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    ${timelineLogs.map((log, index) => {
                                        const prevLog = timelineLogs[index - 1];
                                        let durationStr = '-';
                                        if (prevLog) {
                                            const diffMs = new Date(prevLog.data_transferencia).getTime() - new Date(log.data_transferencia).getTime();
                                            const diffHrs = Math.floor(diffMs / 3600000);
                                            const diffMins = Math.floor((diffMs % 3600000) / 60000);
                                            durationStr = `${diffHrs}h ${diffMins}m`;
                                        }
                                        const resp = String(log.responsavel_badge || 'SISTEMA');
                                        const respFmt = resp.includes('::') ? `${resp.split('::')[0]} (${resp.split('::')[1]})` : resp;
                                        return `
                                                            <tr>
                                                                <td>${new Date(log.data_transferencia).toLocaleString('pt-BR')}</td>
                                                                <td><strong>${log.setor_origem || 'CEIC'}</strong> ➔ <strong>${log.setor_destino}</strong></td>
                                                                <td>${durationStr}</td>
                                                                <td>${respFmt}</td>
                                                                <td class="obs">${log.observacoes || '-'}</td>
                                                            </tr>
                                                        `;
                                    }).join('')}
                                                </tbody>
                                            </table>
                                            <script>window.onload = function() { window.print(); window.close(); }</script>
                                        </body></html>
                                    `;
                                    printWindow.document.write(html);
                                    printWindow.document.close();
                                }} className="px-3 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-200 transition-colors">
                                    Exportar PDF
                                </button>
                                <button onClick={() => setTimelineModalItem(null)} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
                            </div>
                        </div>
                        <div className="overflow-y-auto pr-2 pb-4 flex-1">
                            {isLoadingTimeline ? (
                                <div className="text-center text-gray-500 py-8">Carregando linha do tempo...</div>
                            ) : timelineLogs.length > 0 ? (
                                <div className="space-y-4 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-slate-300 before:to-transparent">
                                    {timelineLogs.map((log, index) => {
                                        const prevLog = timelineLogs[index - 1];
                                        let durationStr = '';
                                        if (prevLog) {
                                            const diffMs = new Date(prevLog.data_transferencia).getTime() - new Date(log.data_transferencia).getTime();
                                            const diffHrs = Math.floor(diffMs / 3600000);
                                            const diffMins = Math.floor((diffMs % 3600000) / 60000);
                                            durationStr = `Ficou ${diffHrs}h ${diffMins}m`;
                                        }
                                        return (
                                            <div key={log.id} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                                                <div className="flex items-center justify-center w-10 h-10 rounded-full border border-white bg-slate-300 group-[.is-active]:bg-blue-500 text-slate-500 group-[.is-active]:text-white shadow shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 z-10">
                                                    <MapPin size={16} />
                                                </div>
                                                <div className="w-[calc(100%-4rem)] md:w-[calc(50%-2.5rem)] p-4 rounded-xl border border-slate-200 bg-white shadow-sm hover:shadow-md transition-shadow">
                                                    <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-2">
                                                        <time className="font-mono text-xs font-bold text-purple-600 bg-purple-50 px-2 py-1 rounded">{new Date(log.data_transferencia).toLocaleString('pt-BR')}</time>
                                                        {durationStr && <div className="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-1 rounded">{durationStr}</div>}
                                                    </div>

                                                    <div className="flex items-center gap-3 mb-4">
                                                        <div className="flex-1 bg-slate-50 p-2 rounded border border-slate-100 text-center">
                                                            <div className="text-[10px] text-slate-400 uppercase font-bold">Origem</div>
                                                            <div className="font-bold text-slate-700">{log.setor_origem || 'CEIC'}</div>
                                                        </div>
                                                        <ArrowRight className="text-slate-300 shrink-0" size={16} />
                                                        <div className="flex-1 bg-purple-50 p-2 rounded border border-purple-100 text-center">
                                                            <div className="text-[10px] text-purple-400 uppercase font-bold">Destino</div>
                                                            <div className="font-bold text-purple-700">{log.setor_destino}</div>
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-col gap-1 text-sm bg-slate-50 p-2 rounded">
                                                        <div className="text-xs text-slate-500 font-bold flex items-center gap-1">
                                                            <User size={12} /> Responsável pela Movimentação
                                                        </div>
                                                        <div className="font-medium text-slate-800">{String(log.responsavel_badge || 'SISTEMA').split('::')[0]}</div>
                                                        {String(log.responsavel_badge || '').includes('::') && <div className="text-xs text-slate-500">{String(log.responsavel_badge).split('::')[1]}</div>}
                                                    </div>

                                                    {log.observacoes && (
                                                        <div className="mt-3 text-xs bg-red-50 text-red-700 p-2 rounded border border-red-100">
                                                            <strong>Observação/Defeito:</strong> {log.observacoes}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="text-center text-gray-500 py-8">Nenhuma movimentação registrada para este equipamento.</div>
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default AdminFleetCRUD;
