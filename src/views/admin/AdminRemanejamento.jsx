import { useState } from 'react';
import { ArrowUpRight, AlertCircle, Send } from 'lucide-react';
import { SearchDropdown } from '../../components/SharedUI';

export const AdminRemanejamento = ({ inventory, onRemanejamento, showNotification, unidades }) => {
    const [selectedTag, setSelectedTag] = useState('');
    const [destinationSector, setDestinationSector] = useState('');
    const [destinationBed, setDestinationBed] = useState('');
    const [patient_mv, setPatient_mv] = useState('');
    const [patientName, setPatientName] = useState('');
    const [collaboratorName, setCollaboratorName] = useState('');
    const [collaboratorBadge, setCollaboratorBadge] = useState('');

    const availableEquipments = inventory.filter(i => i.status === 'available');

    const handleMVChange = (e) => {
        const val = e.target.value; setPatient_mv(val);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!selectedTag || !destinationSector || !collaboratorName || !collaboratorBadge) {
            showNotification('error', 'Preencha todos os campos obrigatórios com asterisco (*).');
            return;
        }

        onRemanejamento({
            tag: selectedTag, destination: destinationSector, destinationBed, patient_mv,
            patientName, collaboratorName, collaboratorBadge
        });

        setSelectedTag(''); setDestinationSector(''); setDestinationBed(''); setPatient_mv('');
        setPatientName(''); setCollaboratorName(''); setCollaboratorBadge('');
    };

    return (
        <div className="pb-20 animate-fade-in max-w-4xl mx-auto">
            <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2 mb-6">
                <Send className="text-purple-600" /> Remanejamento de Equipamentos
            </h2>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 sm:p-8">
                <div
                    className="bg-purple-50 p-4 rounded-xl border border-purple-100 mb-8 flex items-start gap-3">
                    <AlertCircle className="text-purple-600 shrink-0 mt-0.5" />
                    <p className="text-sm text-purple-800">
                        Utilize esta ferramenta para <strong>remanejar</strong> um equipamento em estoque
                        para um setor assistencial. O equipamento constará na aba da unidade aguardando que
                        eles cliquem em "Confirmar Recebimento".
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="space-y-4">
                        <h3 className="font-bold text-gray-700 border-b pb-2">1. Seleção de Equipamento e
                            Destino</h3>
                        <div>
                            <label className="label">Equipamento (Apenas itens Disponíveis) *</label>
                            <SearchDropdown value={selectedTag} onChange={setSelectedTag}
                                options={availableEquipments.map(e => ({
                                    value: e.tag, label: `${e.tag} -
                                            ${e.model} (${e.type})`
                                }))}
                                placeholder="Selecione ou busque a TAG do equipamento..."
                                className="border-gray-300 h-[50px] font-medium"
                            />
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="label">Setor de Destino *</label>
                                <select className="input h-[50px]" value={destinationSector} onChange={e =>
                                    setDestinationSector(e.target.value)}>
                                    <option value="">Selecione o setor...</option>
                                    {unidades?.map(u => (
                                        <option key={u.login} value={u.login}>
                                            {u.login} - {u.nome || u.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="label">{(unidades?.find(u => u.login === destinationSector)?.nome?.toUpperCase().includes('CIRURG') || destinationSector === '09B2') ? 'Sala Cirúrgica' : 'Leito de Destino'}</label>
                                <input type="text" className="input h-[50px]" value={destinationBed}
                                    onChange={e => setDestinationBed(e.target.value)} placeholder={(unidades?.find(u => u.login === destinationSector)?.nome?.toUpperCase().includes('CIRURG') || destinationSector === '09B2') ? 'Ex: Sala 03' : 'Ex: Leito 12'} />
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4 pt-4">
                        <h3 className="font-bold text-gray-700 border-b pb-2">2. Vínculo do Paciente <span
                            className="text-gray-400 font-normal text-sm">(Opcional)</span></h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div><label className="label">Registro MV</label><input type="text"
                                className="input" value={patient_mv} onChange={handleMVChange}
                                placeholder="Ex: 123456" /></div>
                            <div><label className="label">Nome do Paciente</label><input type="text"
                                className="input" value={patientName} onChange={e =>
                                    setPatientName(e.target.value)} placeholder="Se conhecido..." /></div>
                        </div>
                    </div>

                    <div className="space-y-4 pt-4">
                        <h3 className="font-bold text-gray-700 border-b pb-2">3. Responsável pelo
                            Remanejamento</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div><label className="label">Seu Nome *</label><input type="text"
                                className="input" value={collaboratorName} onChange={e =>
                                    setCollaboratorName(e.target.value)} placeholder="Nome do responsável da CEIC" /></div>
                            <div><label className="label">Sua Matrícula *</label><input type="text"
                                className="input" value={collaboratorBadge} onChange={e =>
                                    setCollaboratorBadge(e.target.value)} placeholder="Ex: 98765" /></div>
                        </div>
                    </div>

                    <div className="pt-6">
                        <button type="submit"
                            className="w-full h-[50px] rounded-xl bg-purple-600 text-white font-bold hover:bg-purple-700 flex items-center justify-center gap-2 shadow-lg shadow-purple-200 transition-colors text-lg">
                            Confirmar Remanejamento
                            <ArrowUpRight size={20} />
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default AdminRemanejamento;
