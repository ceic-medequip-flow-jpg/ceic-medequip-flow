import { useState, useMemo } from 'react';
import { SprayCan, CheckCircle, Search } from 'lucide-react';
import { normLower } from '../../utils/helpers';

export const CleaningView = ({ inventory, onRelease }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [releasingId, setReleasingId] = useState(null);
    const cleaningItems = inventory.filter(i => i.status === 'cleaning');

    const filteredItems = useMemo(() => {
        if (!searchTerm.trim()) return cleaningItems;
        const lower = normLower(searchTerm);
        return cleaningItems.filter(i =>
            (i.tag && normLower(i.tag).includes(lower)) ||
            (i.type && normLower(i.type).includes(lower)) ||
            (i.model && normLower(i.model).includes(lower)) ||
            (i.location && normLower(i.location).includes(lower))
        );
    }, [cleaningItems, searchTerm]);

    return (
        <div className="pb-20 animate-fade-in">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center"><SprayCan className="mr-2 text-yellow-600" /> Sala de Higienização</h2>
                <div className="relative w-full md:w-80">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input
                        type="text"
                        className="input pl-10"
                        placeholder="Buscar por TAG, tipo ou modelo..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredItems.map(item => (
                    <div key={item.id} className="bg-white p-4 rounded-xl shadow-sm border border-yellow-200 relative overflow-hidden flex flex-col h-full">
                        <div className="absolute top-0 right-0 bg-yellow-100 text-yellow-800 text-[10px] md:text-xs px-3 py-1 rounded-bl-lg font-bold uppercase tracking-wide">Em Limpeza</div>

                        <div className="flex-1 mb-4 pr-20">
                            <div className="flex items-center gap-2 mb-2">
                                <span className="font-mono font-bold text-lg text-gray-800 bg-gray-100 px-2 py-0.5 rounded border border-gray-200">{item.tag}</span>
                            </div>
                            <h3 className="font-bold text-md text-gray-800 uppercase leading-snug mb-2">{item.type || 'Tipo Não Informado'}</h3>
                            <div className="text-sm text-gray-600 space-y-1">
                                <p><span className="font-medium">Modelo:</span> {item.model || 'N/A'}</p>
                                {item.location && <p><span className="font-medium">Local:</span> {item.location}</p>}
                            </div>
                        </div>

                        <button
                            onClick={async () => {
                                setReleasingId(item.id);
                                await onRelease(item.id);
                                setReleasingId(null);
                            }}
                            disabled={releasingId === item.id}
                            className={`w-full mt-auto h-[44px] text-white rounded-xl text-sm font-bold flex items-center justify-center transition-colors shadow-sm ${releasingId === item.id ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'}`}
                        >
                            {releasingId === item.id ? (
                                <>Liberando...</>
                            ) : (
                                <><CheckCircle size={18} className="mr-2" /> LIBERAR ITEM</>
                            )}
                        </button>
                    </div>
                ))}

                {cleaningItems.length === 0 && <div className="col-span-full p-12 text-center text-gray-400 border-2 border-dashed border-gray-100 rounded-xl bg-gray-50/50">Nenhum equipamento aguardando higienização.</div>}
                {cleaningItems.length > 0 && filteredItems.length === 0 && <div className="col-span-full p-12 text-center text-gray-400 border-2 border-dashed border-gray-100 rounded-xl bg-gray-50/50">Nenhum resultado para a busca.</div>}
            </div>
        </div>
    );
};

export default CleaningView;
