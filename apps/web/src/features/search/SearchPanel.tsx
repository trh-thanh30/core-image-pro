import { SearchIcon } from "../../components/Icons";

interface SearchPanelProps {
  query: string;
  onQueryChange: (query: string) => void;
  onSemanticSearch: () => Promise<void>;
}

export function SearchPanel({ query, onQueryChange, onSemanticSearch }: SearchPanelProps) {
  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      onSemanticSearch().catch(() => {});
    }
  }

  return (
    <section className="tool-section card-glass">
      <div className="section-header">
        <h3 className="section-title">AI Search</h3>
      </div>
      <div className="search-box">
        <input
          className="search-input"
          placeholder="Describe content, mood, text..."
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={handleKeyDown}
        />
      </div>
      <button className="primary-button cursor-pointer" type="button" onClick={onSemanticSearch}>
        <SearchIcon className="button-icon" />
        Search Gallery
      </button>
    </section>
  );
}
