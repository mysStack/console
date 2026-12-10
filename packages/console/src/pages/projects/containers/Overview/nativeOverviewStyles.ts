/*
 * Please refer to the LICENSE file in the root directory of the project.
 * Preserve the existing project overview layout while rendering it in V4.
 */
import styled from 'styled-components';

const title = '#36435c';
const secondary = '#79879c';
const surface = '#fff';
const mutedSurface = '#f6f8fa';

export const OverviewTitle = styled.h3`
  margin: 0 0 12px;
  color: ${title};
  font-size: 24px;
  line-height: 32px;
  font-weight: 600;
`;

export const OverviewColumns = styled.div`
  display: grid;
  grid-template-columns: minmax(0, calc(66.6667% - 6px)) minmax(0, 1fr);
  gap: 12px;
  & > section,
  & > aside {
    min-width: 0;
  }
  @media (max-width: 860px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const OverviewSurface = styled.div`
  background: ${surface};
  border-radius: 4px;
  box-shadow: 0 4px 8px 0 rgba(36, 46, 66, 0.06);
  margin-bottom: 12px;
  min-width: 0;
`;

export const QuotaNotice = styled(OverviewSurface)`
  display: flex;
  align-items: center;
  min-height: 64px;
  gap: 12px;
  padding: 12px;
  & > svg {
    flex-shrink: 0;
  }
  & > div {
    flex: 1;
    min-width: 0;
  }
  & strong {
    display: block;
    font-weight: 600;
    font-size: 12px;
    line-height: 20px;
    color: ${title};
  }
  & p {
    margin: 0;
    font-size: 12px;
    line-height: 20px;
    color: ${secondary};
  }
  & button {
    flex-shrink: 0;
    height: 32px;
    min-width: 96px;
    margin-left: 4px;
  }
  @media (max-width: 600px) {
    flex-wrap: wrap;
  }
`;

export const HelpCard = styled(OverviewSurface)`
  padding-bottom: 8px;
`;

export const HelpHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  padding: 12px;
  font-size: 12px;
  font-weight: 600;
  color: ${title};
`;

export const HelpLink = styled.div`
  padding: 6px 12px;
  line-height: 20px;
  font-size: 12px;
  background: ${mutedSurface};
  & + & {
    margin-top: 4px;
  }
`;

export const AppsHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  font-weight: 600;
  color: ${title};
`;

export const AppsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 0 12px 12px;
  @media (max-width: 720px) {
    grid-template-columns: 1fr;
  }
`;

export const AppTile = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px;
  border-radius: 4px;
  background: ${mutedSurface};
  & > div {
    min-width: 0;
  }
  & strong,
  & p {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    margin: 0;
    line-height: 20px;
    font-size: 12px;
  }
  & p {
    color: ${secondary};
  }
`;
