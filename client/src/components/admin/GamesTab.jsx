export function GamesTab({ games, gameForm, setGameForm, onAddGame }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <div className="lg:col-span-6 space-y-3">
        <h2 className="font-display text-xl font-bold">Configured Games</h2>
        <div className="editorial-panel divide-y divide-[#D4CCBD]">
          {games.map((g) => (
            <div key={g.id} className="p-4 space-y-1">
              <div className="flex justify-between">
                <span className="font-display font-bold">{g.name}</span>
                <span className="font-mono text-xs text-[#A65E3C]">{g.slug}</span>
              </div>
              <p className="text-xs text-[#77776D]">
                {g.publisher} · Squad: {g.min_squad_size}–{g.max_squad_size} · ID:{' '}
                {g.identifier_label}
              </p>
            </div>
          ))}
        </div>
      </div>

      <form onSubmit={onAddGame} className="lg:col-span-6 editorial-panel p-6 space-y-4">
        <h2 className="font-display text-xl font-bold">Add Supported Game (Database-Driven)</h2>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Full Title</label>
            <input
              type="text"
              value={gameForm.name}
              onChange={(e) => setGameForm({ ...gameForm, name: e.target.value })}
              placeholder="e.g. Valorant Mobile"
              className="input-editorial"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Short Name</label>
            <input
              type="text"
              value={gameForm.shortName}
              onChange={(e) => setGameForm({ ...gameForm, shortName: e.target.value })}
              placeholder="Valorant"
              className="input-editorial"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Publisher</label>
            <input
              type="text"
              value={gameForm.publisher}
              onChange={(e) => setGameForm({ ...gameForm, publisher: e.target.value })}
              className="input-editorial"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Identifier Label</label>
            <input
              type="text"
              value={gameForm.identifierLabel}
              onChange={(e) => setGameForm({ ...gameForm, identifierLabel: e.target.value })}
              className="input-editorial"
              required
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Description</label>
          <textarea
            rows={2}
            value={gameForm.description}
            onChange={(e) => setGameForm({ ...gameForm, description: e.target.value })}
            className="input-editorial"
            required
          />
        </div>
        <button type="submit" className="btn-primary w-full py-2 text-sm">
          Register New Game
        </button>
      </form>
    </div>
  );
}
