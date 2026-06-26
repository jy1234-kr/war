# Faction War Game (세력 전쟁 게임) Documentation

이 문서는 Phaser 3, React, Colyseus 및 TypeScript를 이용해 제작되는 2D 온라인 멀티플레이 세력 전쟁 게임의 설계서 및 개발 진행 상황을 기록합니다.

## 기술 스택
- **프론트엔드**: React, Phaser 3, Tailwind CSS, Lucide Icons, TypeScript
- **백엔드**: Node.js, Express, Colyseus (Multiplayer Game Server), TypeScript
- **데이터베이스**: SQLite (SQLite3) / PostgreSQL (추후 전환 가능하도록 추상화)

## 디렉토리 구조
- `/client`: Phaser 게임 씬, React UI 컴포넌트, 스타일 등 프론트엔드 코드
- `/server`: Colyseus 룸 핸들러, Express API, 데이터베이스 관리 등 백엔드 코드
- `/shared`: 클라이언트와 서버가 공유하는 타입 정의 및 유틸리티 상수
- `/assets`: 게임에 필요한 이미지, 사운드, 스프라이트시트 등의 리소스 파일
- `/docs`: 기획서, 기술 문서 및 로드맵
