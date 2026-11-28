import React, { useState } from 'react';
import { Plus, Trash2, Users } from 'lucide-react';
import { deleteResident, saveResident } from '../services/parcelService';
import type { Resident } from '../types/parcel';

interface ResidentsViewProps {
  residents: Resident[];
  canManageAsStaff: boolean;
}

export const ResidentsView: React.FC<ResidentsViewProps> = ({
  residents,
  canManageAsStaff,
}) => {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!name.trim() || !unit.trim()) {
      setErrorMsg('Informe o nome e a unidade do morador.');
      return;
    }

    setSaving(true);
    try {
      await saveResident({
        name,
        unit,
        email,
        phone,
      });
      setName('');
      setUnit('');
      setEmail('');
      setPhone('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao cadastrar morador.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-200">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Moradores e Unidades
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Cadastre os moradores para vincular automaticamente as etiquetas lidas pela câmera às notificações do celular.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {canManageAsStaff && (
          <form
            onSubmit={handleAdd}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
          >
            <h2 className="text-sm font-semibold text-slate-900">
              Novo Morador
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome Completo *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                placeholder="Ex: Mariana Silva"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Apartamento / Bloco *
              </label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                maxLength={40}
                placeholder="Ex: Apto 302 - Bloco B"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                E-mail Google (para push no celular)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={120}
                placeholder="morador@gmail.com"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Telefone / WhatsApp
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={30}
                placeholder="(11) 99999-9999"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-red-700 bg-red-50 p-2.5 rounded-lg border border-red-200">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors inline-flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              {saving ? 'Cadastrando...' : 'Cadastrar Morador'}
            </button>
          </form>
        )}

        <div
          className={`${
            canManageAsStaff ? 'lg:col-span-8' : 'lg:col-span-12'
          } bg-white border border-slate-200 rounded-2xl overflow-hidden`}
        >
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-slate-500" />
              Diretório de Unidades ({residents.length})
            </h2>
          </div>

          {residents.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-800">
                Nenhum morador cadastrado ainda
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Adicione moradores ao lado para agilizar a vinculação automática das etiquetas.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {residents.map((r) => (
                <div
                  key={r.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{r.unit}</span>
                      {r.email && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{r.email}</span>
                        </>
                      )}
                      {r.phone && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">{r.phone}</span>
                        </>
                      )}
                    </div>
                    <p className="text-sm font-medium text-slate-900 mt-0.5 truncate">
                      {r.name}
                    </p>
                  </div>

                  {canManageAsStaff && (
                    <button
                      type="button"
                      onClick={() => void deleteResident(r.id)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 transition-colors"
                      aria-label={`Remover ${r.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
