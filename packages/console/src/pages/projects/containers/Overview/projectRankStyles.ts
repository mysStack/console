import styled from 'styled-components';
import { OverviewSurface } from './nativeOverviewStyles';
export const Card = styled(OverviewSurface)`
  padding: 12px;
  color: #242e42;
`;
export const Title = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  color: #36435c;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.67;
`;
export const Sort = styled.div`
  display: flex;
  padding: 2px;
  border-radius: 4px;
  background: #e3e9ef;
  button {
    display: grid;
    place-items: center;
    width: 36px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: 2px;
    background: transparent;
    cursor: pointer;
  }
  button[aria-pressed='true'] {
    background: white;
  }
`;
export const Filters = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  gap: 12px;
  & > * {
    min-width: 0;
  }
`;
export const List = styled.div`
  margin-top: 12px;
  min-height: 392px;
  & > button {
    width: 100%;
  }
  & > p {
    text-align: center;
    padding: 36px 0;
    color: #79879c;
  }
`;
export const Row = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  min-height: 64px;
  margin-bottom: 8px;
  border-radius: 4px;
  background: #f9fbfd;
  font-size: 12px;
  line-height: 1.67;
  & > svg {
    flex: 0 0 40px;
  }
  & > div {
    flex: 1;
    min-width: 0;
  }
  a,
  b,
  span {
    display: block;
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
  }
  a,
  b {
    font-weight: 700;
    color: #242e42;
  }
  a:hover {
    text-decoration: underline;
  }
  span {
    color: #79879c;
  }
  strong {
    flex-shrink: 0;
    font-size: 16px;
    font-weight: 600;
    line-height: 1.67;
  }
`;
export const Footer = styled.div`
  margin: 12px -12px -12px;
  padding: 12px;
  border-top: 1px solid #ccd3db;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  button:only-child {
    width: 100%;
  }
`;
