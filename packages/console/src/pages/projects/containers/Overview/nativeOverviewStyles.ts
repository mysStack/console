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
  gap: 18px;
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

export const BaseBanner = styled(OverviewSurface)`
  position: relative;
  min-height: 144px;
  padding: 0 170px 0 12px;
  overflow: hidden;
  @media (max-width: 720px) {
    padding-right: 12px;
  }
`;

export const BannerHeader = styled.div`
  position: relative;
  height: 72px;
  display: flex;
  align-items: center;
  gap: 12px;
  & > svg {
    flex: 0 0 40px;
  }
`;

export const BannerText = styled.div`
  min-width: 0;
  padding: 8px 12px;
  background: ${mutedSurface};
  border-radius: 4px;
  & > div {
    font-size: 12px;
    line-height: 20px;
    font-weight: 600;
    color: ${title};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  & > p {
    margin: 0;
    color: ${secondary};
    font-size: 12px;
    line-height: 20px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

export const BannerHeadline = styled(BannerText)`
  flex: 1;
  align-self: stretch;
  margin-top: 12px;
`;

export const BannerDetails = styled.div`
  display: flex;
  min-width: 0;
  padding: 0 8px 8px;
  background: ${mutedSurface};
  height: 72px;
  border-radius: 4px 4px 0 0;
  & > div {
    max-width: 100%;
  }
`;

export const BannerImage = styled.img`
  position: absolute;
  top: 0;
  right: 12px;
  width: 138px;
  height: 120px;
  pointer-events: none;
  @media (max-width: 720px) {
    display: none;
  }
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

export const SectionTitle = styled.div`
  margin-bottom: 8px;
  color: ${title};
  font-size: 12px;
  line-height: 20px;
  font-weight: 600;
`;

export const RankCard = styled(OverviewSurface)`
  padding: 12px 0;
`;

export const RankHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 2px 12px 14px;
  color: ${title};
  font-size: 12px;
  font-weight: 600;
  & > :last-child {
    width: 166px;
    max-width: 60%;
  }
`;

export const RankEmpty = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  height: 140px;
  background: ${mutedSurface};
  margin: 0 12px;
  gap: 8px;
  color: ${title};
  font-size: 12px;
`;

export const RankRow = styled.div`
  position: relative;
  height: 48px;
  margin: 0 12px;
  overflow: hidden;
  background: ${mutedSurface};
  & + & {
    margin-top: 2px;
  }
`;

export const RankBar = styled.div`
  position: absolute;
  inset: 0 auto 0 0;
  background: linear-gradient(rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.06)), #e3e9f0;
  pointer-events: none;
`;

export const RankRowContent = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 48px;
  padding: 4px 12px;
  & > svg {
    flex: 0 0 40px;
  }
  & > div {
    flex: 1;
    min-width: 0;
    overflow: hidden;
  }
  & > div > div {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: ${title};
    font-weight: 600;
    line-height: 20px;
  }
  & > div > p {
    margin: 0;
    color: ${secondary};
    line-height: 20px;
  }
  & > strong {
    white-space: nowrap;
    color: ${title};
    font-size: 20px;
    line-height: 32px;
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
