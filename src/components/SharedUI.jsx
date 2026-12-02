import { useState, useEffect, useRef } from 'react';
import { Clock, Siren, Search, ChevronDown } from 'lucide-react';
import { normLower } from '../utils/helpers';

export const LiveTimer = ({ startTime, variant = 'pending', slaLimitSeconds = 1200 }) => {
    const [elapsed, setElapsed] = useState(0);

    useEffect(() => {
        if (!startTime) return;
        const start = new Date(startTime).getTime();
        const update = () => {
            const now = new Date().getTime();
            setElapsed(Math.max(0, Math.floor((now - start) / 1000)));
        };
        update();
        const interval = setInterval(update, 1000);
        return () => clearInterval(interval);
    }, [startTime]);

    const m = Math.floor(elapsed / 60);
    const s = elapsed % 60;
    let formatted = '';
    if (m >= 60) {
        const h = Math.floor(m / 60);
        const remM = m % 60;
        formatted = `${h}h ${String(remM).padStart(2, '0')}m`;
    } else {
        formatted = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }

    const isOverdue = elapsed >= slaLimitSeconds;

    let styleClass = '';
    if (variant === 'pending' || variant === 'unavailable_ast') {
        styleClass = isOverdue ? 'bg-red-100 text-red-700 border-red-300 animate-pulse' : 'bg-blue-50 text-blue-700 border-blue-200';
    } else if (variant === 'notified_op' || variant === 'waitlist_ast') {
        styleClass = 'bg-yellow-100 text-yellow-800 border-yellow-300';
    } else if (variant === 'waitlist_op') {
        styleClass = 'bg-blue-100 text-blue-800 border-blue-300';
    }

    return (
        <span className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold font-mono border shadow-sm
        transition-colors ${styleClass}`} title="Tempo de espera">
            <Clock size={14} />
            {formatted}
        </span>
    );
};

export const StatusBadge = ({ status }) => {
    const config = {
        available: { label: 'Disponível', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
        allocated: { label: 'Em Uso', color: 'bg-blue-100 text-blue-800 border-blue-200' },
        in_use: { label: 'Em Uso', color: 'bg-blue-100 text-blue-800 border-blue-200' },
        pickup_requested: { label: 'Devolução Solicitada', color: 'bg-amber-100 text-amber-800 border-amber-200' },
        maintenance: { label: 'Manutenção', color: 'bg-red-100 text-red-800 border-red-200' },
        cleaning: { label: 'Higienização', color: 'bg-teal-100 text-teal-800 border-teal-200' },
        preventive: { label: 'Ag. Preventiva', color: 'bg-purple-100 text-purple-800 border-purple-200' },
        irregular: { label: 'Irregular', color: 'bg-orange-100 text-orange-800 border-orange-200' },
        backup: { label: 'Backup (Restrito)', color: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
        inactive: { label: 'Inativo', color: 'bg-slate-100 text-slate-500 border-slate-200' }
    };

    const current = config[status] || { label: status || 'Desconhecido', color: 'bg-gray-100 text-gray-800 border-gray-200' };

    return (
        <span className={`px-2.5 py-1 text-xs font-semibold rounded-md border ${current.color}`}>
            {current.label}
        </span>
    );
};

export const UrgencyBadge = ({ isUrgent }) => (
    isUrgent
        ? <span
            className="flex items-center text-xs font-bold text-red-600 bg-red-50 px-2 py-1 rounded border border-red-200">
            <Siren size={12} className="mr-1 animate-pulse" /> EMERGÊNCIA
        </span>
        : <span
            className="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-1 rounded border border-blue-200">Rotina</span>
);

export const SearchDropdown = ({ value, onChange, options = [], placeholder, className }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [focusedIndex, setFocusedIndex] = useState(-1);
    const [dropDirection, setDropDirection] = useState('down');
    const ref = useRef(null);

    useEffect(() => {
        const handleClickOutside = (event) => { if (ref.current && !ref.current.contains(event.target)) setIsOpen(false); };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (isOpen && ref.current) {
            const rect = ref.current.getBoundingClientRect();
            // If less than 260px space below AND enough space above, open upwards
            if (window.innerHeight - rect.bottom < 260 && rect.top > 260) {
                setDropDirection('up');
            } else {
                setDropDirection('down');
            }
        }
    }, [isOpen]);

    const selectedOption = options.find(opt => opt.value === value);
    const filteredOptions = options.filter(opt => {
        const normalizedSearch = normLower(search);
        const aliases = Array.isArray(opt.aliases) ? opt.aliases : [];
        return normLower(opt.label).includes(normalizedSearch) ||
            normLower(opt.value).includes(normalizedSearch) ||
            aliases.some(alias => normLower(alias).includes(normalizedSearch));
    });

    useEffect(() => { setFocusedIndex(-1); }, [search, isOpen]);

    useEffect(() => { setIsOpen(false); }, [value]);

    const handleKeyDown = (e) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setFocusedIndex(prev => (prev < filteredOptions.length - 1 ? prev + 1 : prev));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setFocusedIndex(prev => (prev > 0 ? prev - 1 : 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (focusedIndex >= 0 && focusedIndex < filteredOptions.length) {
                onChange(filteredOptions[focusedIndex].value);
                setIsOpen(false);
            } else if (filteredOptions.length > 0) {
                onChange(filteredOptions[0].value);
                setIsOpen(false);
            }
        }
    };

    return (
        <div
            className={`relative ${isOpen ? 'z-[9999] search-dropdown-open' : 'z-10'}`}
            style={isOpen ? { zIndex: 99999, position: 'relative' } : { position: 'relative' }}
            ref={ref}
        >
            <div
                className={`input flex items-center justify-between cursor-pointer !bg-white ${className || ''} ${!selectedOption ? 'text-gray-500' : 'text-gray-800'} ${isOpen ? 'ring-2 ring-blue-600 border-blue-600 shadow-lg' : ''}`}
                style={{ backgroundColor: '#ffffff', opacity: 1 }}
                onClick={() => { setIsOpen(!isOpen); setSearch(''); }}
                tabIndex={0}
            >
                <span className="truncate pr-4">{selectedOption ? selectedOption.label : placeholder}</span>
                <ChevronDown size={18} className={`text-gray-500 shrink-0 transition-transform ${isOpen ? 'rotate-180 text-blue-600' : ''}`} />
            </div>
            {isOpen && (
                <div
                    className={`absolute left-0 right-0 w-full !bg-white border-2 border-blue-500 rounded-xl shadow-2xl overflow-hidden ${dropDirection === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'}`}
                    style={{ zIndex: 100000, backgroundColor: '#ffffff', opacity: 1, boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.15)' }}
                >
                    <div className="p-2 border-b border-gray-200 bg-gray-50 flex items-center gap-2" style={{ backgroundColor: '#f9fafb', opacity: 1 }}>
                        <Search size={16} className="text-blue-600 ml-1 shrink-0" />
                        <input
                            autoFocus
                            type="text"
                            className="w-full p-2 bg-white border border-gray-300 rounded-lg outline-none text-sm text-gray-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-200"
                            style={{ backgroundColor: '#ffffff', opacity: 1 }}
                            placeholder="Digite para buscar..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            onKeyDown={handleKeyDown}
                        />
                    </div>
                    <div className="max-h-56 overflow-y-auto bg-white divide-y divide-gray-100" style={{ backgroundColor: '#ffffff', opacity: 1 }}>
                        {filteredOptions.length > 0 ? (
                            filteredOptions.map((opt, idx) => (
                                <div
                                    key={opt.value}
                                    className={`p-3 text-sm cursor-pointer transition-colors ${value === opt.value || focusedIndex === idx ? 'bg-blue-100 text-blue-900 font-bold' : 'bg-white text-gray-800 hover:bg-blue-50'}`}
                                    style={{ backgroundColor: value === opt.value || focusedIndex === idx ? '#dbeafe' : '#ffffff', opacity: 1 }}
                                    onMouseDown={(e) => { e.preventDefault(); }}
                                    onClick={() => {
                                        onChange(opt.value);
                                        setIsOpen(false);
                                    }}
                                >
                                    {opt.label}
                                </div>
                            ))
                        ) : (
                            <div className="p-4 text-center text-sm text-gray-500 bg-white" style={{ backgroundColor: '#ffffff', opacity: 1 }}>
                                Nenhum item encontrado.
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
