import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { LogMatch, groupMatchesByLine } from './match';
import { LogContent, LogLine, LogList, LogNumber } from './styles';

interface Props {
  followTail: boolean;
  lines: string[];
  lineNumbers: number[];
  matches: LogMatch[];
  currentIndex: number;
}

function renderLineContent(
  text: string,
  lineMatches: Array<LogMatch & { index: number }>,
  currentIndex: number,
) {
  if (lineMatches.length === 0) {
    return text;
  }

  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  lineMatches.forEach(item => {
    if (item.start > cursor) {
      nodes.push(<span key={`t-${cursor}`}>{text.slice(cursor, item.start)}</span>);
    }
    nodes.push(
      <span
        key={`m-${item.index}`}
        className={item.index === currentIndex ? 'log-highlight-current' : 'log-search-match'}
      >
        {text.slice(item.start, item.end)}
      </span>,
    );
    cursor = item.end;
  });
  if (cursor < text.length) {
    nodes.push(<span key="tail">{text.slice(cursor)}</span>);
  }
  return nodes;
}

const LogLineRow = React.memo(function LogLineRow({
  text,
  lineNumber,
  lineMatches,
  currentIndex,
  isCurrent,
}: {
  text: string;
  lineNumber: number;
  lineMatches: Array<LogMatch & { index: number }>;
  currentIndex: number;
  isCurrent: boolean;
}) {
  return (
    <LogLine data-line={lineNumber} className={isCurrent ? 'is-current' : undefined}>
      <LogNumber>{lineNumber}</LogNumber>
      <LogContent>{renderLineContent(text, lineMatches, currentIndex)}</LogContent>
    </LogLine>
  );
});

export function LogLines({ followTail, lines, lineNumbers, matches, currentIndex }: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  const currentLine = matches[currentIndex]?.lineNumber;
  const matchesByLine = useMemo(() => groupMatchesByLine(matches), [matches]);
  const emptyMatches = useMemo(() => [] as Array<LogMatch & { index: number }>, []);

  const atTail = useRef(true);

  useLayoutEffect(() => {
    if (!followTail) {
      atTail.current = true;
      return;
    }
    const list = listRef.current;
    if (list && atTail.current) {
      list.scrollTop = list.scrollHeight;
    }
  }, [followTail, lines]);

  useEffect(() => {
    if (!currentLine || !listRef.current) {
      return;
    }
    const node = listRef.current.querySelector(`[data-line="${currentLine}"]`);
    node?.scrollIntoView({ block: 'nearest' });
  }, [currentLine, currentIndex]);

  return (
    <LogList
      ref={listRef}
      className="container-log-lazy-log"
      data-test="container-log-lines"
      onScroll={({ currentTarget: list }) => {
        if (followTail) {
          atTail.current = list.scrollHeight - list.clientHeight - list.scrollTop <= 2;
        }
      }}
    >
      {lineNumbers.map(lineNumber => (
        <LogLineRow
          key={lineNumber}
          text={lines[lineNumber - 1] ?? ''}
          lineNumber={lineNumber}
          lineMatches={matchesByLine.get(lineNumber) || emptyMatches}
          currentIndex={currentIndex}
          isCurrent={currentLine === lineNumber}
        />
      ))}
    </LogList>
  );
}
