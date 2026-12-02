import { useState, useMemo } from 'react';
import { Truck } from 'lucide-react';
import { SearchDropdown } from '../../components/SharedUI';
import { NewRequestForm } from '../assistencial/NewRequestForm';

export const AdminDirectDeliveryForm = ({ onDirectDelivery, showNotification, inventory, unidades, sectorLogin, onBack }) => {
    const [tag, setTag] = useState('');
    const [patientMV, setPatientMV] = useState('');
    const [patientBed, setPatientBed] = useState('');
    const [patientName, setPatientName] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const availableEquipment = useMemo(() => {
        return inventory.filter(e => ['CEIC', 'ESTOQUE CENTRAL'].includes(e.location) && ['available', 'in_use', 'allocated'].includes(e.status))
            .sort((a, b) => a.tag.localeCompare(b.tag));
    }, [inventory]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!tag || !sectorLogin) {
            showNotification('error', 'Preencha a TAG e o Setor de Destino.');
            return;
        }
        setSubmitting(true);
        await onDirectDelivery({ tag, destinationSector: sectorLogin, patientMV, patientBed, patientName });
        setSubmitting(false);
        setTag(''); setPatientMV(''); setPatientBed(''); setPatientName('');
    };

    const sectorName = unidades?.find(u => u.login === sectorLogin)?.nome || sectorLogin;

    return (
        <div className="animate-fade-in">
            <div className="w-full max-w-screen-xl mx-auto mb-4 flex flex-col sm:flex-row justify-between items-start sm:items-center bg-purple-50 p-4 rounded-xl border border-purple-200 shadow-sm gap-3">
                <div className="flex items-center gap-3">
                    <div className="p-2 bg-purple-100 text-purple-600 rounded-lg">
                        <Truck size={20} />
                    </div>
                    <div>
                        <span className="text-xs text-purple-600 font-bold uppercase block">Entrega Direta para o Setor</span>
                        <span className="text-lg font-black text-purple-900">{sectorLogin} - {sectorName}</span>
                    </div>
                </div>
                <button onClick={onBack} className="text-sm font-bold text-purple-600 hover:text-purple-800 underline transition-colors">Alterar Setor</button>
            </div>

            <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                        <label className="label">TAG do Equipamento (Apenas disponíveis) *</label>
                        <SearchDropdown
                            value={tag}
                            onChange={setTag}
                            options={availableEquipment.map(eq => ({ value: eq.tag, label: `${eq.tag} - ${eq.type || eq.model}` }))}
                            placeholder="Selecione ou busque a TAG do equipamento..."
                            className="border-gray-300 h-[50px] font-medium"
                        />
                    </div>
                    <div>
                        <label className="label">Nome do Paciente (Opcional)</label>
                        <input type="text" className="input" value={patientName} onChange={e => setPatientName(e.target.value)} />
                    </div>
                    <div>
                        <label className="label">MV do Paciente (Opcional)</label>
                        <input type="text" className="input" value={patientMV} onChange={e => setPatientMV(e.target.value.replace(/\D/g, ''))} />
                    </div>
                    <div>
                        <label className="label">Leito / Sala (Opcional)</label>
                        <input type="text" className="input" value={patientBed} onChange={e => setPatientBed(e.target.value)} />
                    </div>
                </div>
                <div className="mt-8 flex justify-end">
                    <button type="submit" disabled={submitting} className="btn-primary flex items-center gap-2 px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl transition-colors disabled:opacity-50 shadow-md">
                        <Truck size={20} /> {submitting ? 'Registrando...' : 'Realizar Entrega Direta'}
                    </button>
                </div>
            </form>
        </div>
    );
};

export const AdminEntregaWrapper = ({ onCreateRequest, showNotification, onBack, adminProfile, equipmentCatalog, ventilatoryCatalog, generalCatalog, transportCatalog, fullCatalog, inventory, unidades, onDirectDelivery }) => {
    const [activeTab, setActiveTab] = useState('nova_solicitacao');
    const [selectedSector, setSelectedSector] = useState('');
    const [selectedDirectSector, setSelectedDirectSector] = useState('');

    return (
        <div className="w-full max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-8 pb-20 animate-fade-in">
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                    <Truck className="text-blue-600" /> Entrega de Equipamentos
                </h2>
                <div className="flex bg-gray-100 p-1 rounded-lg">
                    <button onClick={() => setActiveTab('nova_solicitacao')}
                        className={`px-4 py-2 rounded-md font-bold text-sm transition-colors ${activeTab === 'nova_solicitacao' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                        Nova Solicitação (Equipe CEIC)
                    </button>
                    <button onClick={() => setActiveTab('entrega_direta')}
                        className={`px-4 py-2 rounded-md font-bold text-sm transition-colors ${activeTab === 'entrega_direta' ? 'bg-white text-purple-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                        Entregar Equipamento
                    </button>
                </div>
            </div>

            {activeTab === 'nova_solicitacao' ? (
                <>
                    {!selectedSector ? (
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 animate-fade-in">
                            <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 mb-6 flex items-start gap-3">
                                <Truck className="text-blue-600 shrink-0 mt-0.5" />
                                <p className="text-sm text-blue-800">
                                    A <strong>Nova Solicitação</strong> permite que a Gestão crie um pedido oficial para um setor. O pedido cairá na fila da <strong>Equipe Operacional</strong> para ser atendido e entregue.
                                </p>
                            </div>
                            <label className="label text-gray-700">Selecione o Setor de Destino *</label>
                            <select className="input mb-4 h-[50px] font-medium" value={selectedSector} onChange={e => setSelectedSector(e.target.value)}>
                                <option value="">Selecione o setor...</option>
                                {(unidades || []).filter(u => u.login !== 'CEIC').map(u => (
                                    <option key={u.login} value={u.login}>{u.login} - {u.nome}</option>
                                ))}
                            </select>
                        </div>
                    ) : (
                        <div className="animate-fade-in">
                            <div className="w-full max-w-screen-xl mx-auto mb-4 flex flex-col sm:flex-row justify-between items-start sm:items-center bg-blue-50 p-4 rounded-xl border border-blue-200 shadow-sm gap-3">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
                                        <Truck size={20} />
                                    </div>
                                    <div>
                                        <span className="text-xs text-blue-600 font-bold uppercase block">Solicitação para o Setor</span>
                                        <span className="text-lg font-black text-blue-900">{selectedSector} - {unidades?.find(u => u.login === selectedSector)?.nome || ''}</span>
                                    </div>
                                </div>
                                <button onClick={() => setSelectedSector('')} className="text-sm font-bold text-blue-600 hover:text-blue-800 underline transition-colors">Alterar Setor</button>
                            </div>
                            <NewRequestForm onCreateRequest={onCreateRequest} showNotification={showNotification}
                                sectorSelo={selectedSector} onBack={() => setSelectedSector('')}
                                adminProfile={adminProfile} equipmentCatalog={equipmentCatalog} ventilatoryCatalog={ventilatoryCatalog} generalCatalog={generalCatalog} fullCatalog={fullCatalog} />
                        </div>
                    )}
                </>
            ) : (
                <>
                    {!selectedDirectSector ? (
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 animate-fade-in">
                            <div className="bg-purple-50 p-4 rounded-xl border border-purple-100 mb-6 flex items-start gap-3">
                                <Truck className="text-purple-600 shrink-0 mt-0.5" />
                                <p className="text-sm text-purple-800">
                                    A <strong>Entrega Direta</strong> permite que a Gestão transfira um equipamento diretamente para um setor logado, gerando um pedido automático que cairá na fila da unidade para Confirmação de Recebimento.
                                </p>
                            </div>
                            <label className="label text-gray-700">Selecione o Login de Destino (Setor) *</label>
                            <select className="input mb-4 h-[50px] font-medium border-purple-200 focus:border-purple-500" value={selectedDirectSector} onChange={e => setSelectedDirectSector(e.target.value)}>
                                <option value="">Selecione o setor...</option>
                                {(unidades || []).filter(u => u.login !== 'CEIC').map(u => (
                                    <option key={u.login} value={u.login}>{u.login} - {u.nome}</option>
                                ))}
                            </select>
                        </div>
                    ) : (
                        <AdminDirectDeliveryForm onDirectDelivery={onDirectDelivery} showNotification={showNotification} inventory={inventory} unidades={unidades} sectorLogin={selectedDirectSector} onBack={() => setSelectedDirectSector('')} />
                    )}
                </>
            )}
        </div>
    );
};

export default AdminEntregaWrapper;
